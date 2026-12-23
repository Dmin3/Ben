import { and, count, eq, or } from "drizzle-orm";
import { getDb } from "@/db/client";
import { orderFiles as files, workOrders } from "@/db/schema";
import { AppError } from "@/lib/http";
import { parseFile, privateDownload } from "@/lib/operations/files";
import { cleanupObject, storeObject } from "@/lib/storage/objects";
import { missing, scope } from "./service";

export const readableFiles = (accountId?:string) => accountId ? or(
  eq(files.uploadedBy,"CUSTOMER"),
  and(eq(files.uploadedBy,"ADMIN"),eq(files.current,true),eq(files.visible,true))
) : undefined;
export async function upload(req: Request, id: string, accountId: string) {
  const db = getDb();
  const where = scope(id, accountId);
  const [order] = await db.select({ id: workOrders.id }).from(workOrders).where(where);
  if (!order) throw missing();
  const { bytes, type, name } = await parseFile(req);
  const objectKey = await storeObject("orders", bytes, type);
  try {
    return await db.transaction(async (tx) => {
      const [row] = await tx.select().from(workOrders).where(where).for("update");
      if (!row) throw missing();
      if (!["pending", "needs_info"].includes(row.status))
        throw new AppError(409, "ORDER_LOCKED", "접수·보완 중에만 첨부할 수 있습니다.");
      const [total] = await tx.select({ n: count() }).from(files).where(and(eq(files.orderId,id),eq(files.uploadedBy,"CUSTOMER")));
      if (total.n >= 10) throw new AppError(409, "FILE_LIMIT", "주문당 최대 10개입니다.");
      const [file] = await tx
        .insert(files)
        .values({ orderId: id, name, type, objectKey })
        .returning({ id: files.id, name: files.name, type: files.type });
      return file;
    });
  } catch (error) {
    await cleanupObject(objectKey);
    throw error;
  }
}
export async function download(id: string, fileId: string, accountId?: string) {
  const [row] = await getDb()
    .select({ name: files.name, contentType: files.type, objectKey: files.objectKey })
    .from(files)
    .innerJoin(workOrders, eq(workOrders.id, files.orderId))
    .where(and(scope(id, accountId), eq(files.id, fileId), readableFiles(accountId)));
  if (!row) throw new AppError(404, "FILE_NOT_FOUND", "파일을 찾을 수 없습니다.");
  return privateDownload(row);
}
