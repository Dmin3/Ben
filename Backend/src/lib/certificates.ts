import { eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { accounts, accountCertificates as files } from "@/db/schema";
import { AppError } from "@/lib/http";
import { parseFile, privateDownload } from "@/lib/operations/files";
import { cleanupObject, storeObject } from "@/lib/storage/objects";

const metadata = {name:files.name, contentType:files.contentType, sizeBytes:files.sizeBytes, uploadedAt:files.uploadedAt};

export async function certificateInfo(accountId: string) {
  const [file] = await getDb().select(metadata).from(files).where(eq(files.accountId,accountId));
  return file ?? null;
}

export async function downloadCertificate(accountId: string) {
  const [file] = await getDb().select().from(files).where(eq(files.accountId,accountId));
  if (!file) throw new AppError(404,"CERTIFICATE_NOT_FOUND","등록된 사업자등록증이 없습니다.");
  return privateDownload(file);
}

export async function replaceCertificate(req: Request, accountId: string) {
  const { bytes, name, type } = await parseFile(req);
  const objectKey = await storeObject("certificates", bytes, type);
  const result = await getDb().transaction(async tx => {
    const [company] = await tx.select({id:accounts.id}).from(accounts).where(eq(accounts.id,accountId)).for("update");
    if (!company) throw new AppError(404,"ACCOUNT_NOT_FOUND","고객사가 없습니다.");
    const [old] = await tx.select({key:files.objectKey}).from(files).where(eq(files.accountId,accountId));
    const data = {objectKey,name,contentType:type,sizeBytes:bytes.length,uploadedAt:new Date()};
    const [file] = await tx.insert(files).values({accountId,...data})
      .onConflictDoUpdate({target:files.accountId,set:data}).returning(metadata);
    return {file, previous:old?.key};
  }).catch(async error => {
    await cleanupObject(objectKey);
    throw error;
  });
  if (result.previous) await cleanupObject(result.previous);
  return result.file;
}
