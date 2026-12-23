import { and, count, desc, eq, ilike, inArray, or } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client";
import {
  accounts,
  users,
  orderSubmissions as submissions,
  submissionFiles as files,
} from "@/db/schema";
import type { AuthContext } from "@/lib/auth/types";
import { AppError } from "@/lib/http";
import { storeObject, cleanupObject } from "@/lib/storage/objects";
import { privateDownload } from "@/lib/operations/files";
import { audit } from "@/lib/operations/audit";
import { lockOperator, like, paging, offset } from "@/lib/operations/core";
import { lockAccount } from "@/lib/purchase/cart";

const max = 10 * 1024 * 1024;
const missing = () =>
  new AppError(404, "SUBMISSION_NOT_FOUND", "접수 내역을 찾을 수 없습니다.");
const visible = (accountId?: string) =>
  accountId ? eq(submissions.accountId, accountId) : undefined;
const fileFields = {
  id: files.id,
  submissionId: files.submissionId,
  name: files.name,
  contentType: files.contentType,
  sizeBytes: files.sizeBytes,
};
const types: Record<string, [string, string]> = {
  xlsx: [
    "504b0304",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ],
  xls: ["d0cf11e0a1b11ae1", "application/vnd.ms-excel"],
  pdf: ["255044462d", "application/pdf"],
  png: ["89504e470d0a1a0a", "image/png"],
  jpg: ["ffd8ff", "image/jpeg"],
  jpeg: ["ffd8ff", "image/jpeg"],
  webp: ["52494646", "image/webp"],
  csv: ["", "text/csv"],
};
async function parse(file: FormDataEntryValue) {
  if (!(file instanceof File) || !file.size || file.size > max)
    throw new AppError(
      400,
      "INVALID_FILE",
      "빈 파일 또는 10 MiB를 초과한 파일입니다.",
    );
  const name = file.name.replace(/[\x00-\x1f\\/]/g, "_");
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  const bytes = Buffer.from(await file.arrayBuffer());
  if (
    !Object.hasOwn(types, ext) ||
    !name.includes(".") ||
    name.length > 200 ||
    !bytes.subarray(0, 8).toString("hex").startsWith(types[ext][0]) ||
    (ext === "webp" && bytes.subarray(8, 12).toString() !== "WEBP") ||
    (ext === "csv" && bytes.includes(0))
  )
    throw new AppError(
      400,
      "INVALID_FILE_TYPE",
      "XLSX, XLS, CSV, PDF, JPG, PNG, WebP 파일을 확인해 주세요.",
    );
  return { name, contentType: types[ext][1], sizeBytes: bytes.length, bytes };
}
export async function submit(req: Request, actor: AuthContext) {
  if (Number(req.headers.get("content-length")) > max + 1024 * 256)
    throw new AppError(413, "FILE_TOO_LARGE", "파일 합계 최대 10 MiB입니다.");
  if (!req.headers.get("content-type")?.startsWith("multipart/form-data"))
    throw new AppError(400, "INVALID_FORM", "파일을 첨부해 주세요.");
  const form = await req.formData().catch(() => {
    throw new AppError(400, "INVALID_FORM", "파일 요청을 확인해 주세요.");
  });
  const memo = z
    .string()
    .trim()
    .max(2000)
    .parse(form.get("memo") ?? "");
  const picked = form.getAll("files");
  if (
    !picked.length ||
    picked.length > 10 ||
    picked.reduce((s, v) => s + (v instanceof File ? v.size : 0), 0) > max
  )
    throw new AppError(
      400,
      "FILE_LIMIT",
      "파일은 1~10개, 합계 10 MiB까지 첨부하세요.",
    );
  const parsed = await Promise.all(picked.map(parse));
  const stored: Omit<typeof files.$inferInsert, "submissionId">[] = [];
  try {
    for (const { bytes, ...data } of parsed)
      stored.push({
        ...data,
        objectKey: await storeObject("submissions", bytes, data.contentType),
      });
    return await getDb().transaction(async (tx) => {
      await lockAccount(tx, actor.accountId);
      const [submission] = await tx
        .insert(submissions)
        .values({ accountId: actor.accountId, createdBy: actor.userId, memo })
        .returning();
      const items = await tx
        .insert(files)
        .values(stored.map((x) => ({ ...x, submissionId: submission.id })))
        .returning(fileFields);
      return { ...submission, files: items };
    });
  } catch (e) {
    await Promise.all(stored.map((x) => cleanupObject(x.objectKey)));
    throw e;
  }
}
export const filters = paging.extend({
  status: z.enum(["PENDING", "COMPLETED"]).optional(),
  accountId: z.uuid().optional(),
});
export async function list(q: z.infer<typeof filters>, accountId?: string) {
  const where = and(
    visible(accountId ?? q.accountId),
    q.status ? eq(submissions.status, q.status) : undefined,
    q.q
      ? or(ilike(submissions.memo, like(q.q)), ilike(accounts.name, like(q.q)))
      : undefined,
  );
  const db = getDb();
  const [rows, [total]] = await Promise.all([
    db
      .select({
        submission: submissions,
        customerName: accounts.name,
        createdByName: users.name,
      })
      .from(submissions)
      .innerJoin(accounts, eq(accounts.id, submissions.accountId))
      .innerJoin(users, eq(users.id, submissions.createdBy))
      .where(where)
      .orderBy(desc(submissions.createdAt), desc(submissions.id))
      .limit(q.pageSize)
      .offset(offset(q)),
    db
      .select({ n: count() })
      .from(submissions)
      .innerJoin(accounts, eq(accounts.id, submissions.accountId))
      .where(where),
  ]);
  const attachments = rows.length
    ? await db
        .select(fileFields)
        .from(files)
        .where(
          inArray(
            files.submissionId,
            rows.map((x) => x.submission.id),
          ),
        )
    : [];
  return {
    page: q.page,
    pageSize: q.pageSize,
    total: total.n,
    items: rows.map(({ submission, ...names }) => ({
      ...submission,
      ...names,
      files: attachments.filter((f) => f.submissionId === submission.id),
    })),
  };
}
export async function download(id: string, fileId: string, accountId?: string) {
  const [file] = await getDb()
    .select({
      objectKey: files.objectKey,
      name: files.name,
      contentType: files.contentType,
    })
    .from(files)
    .innerJoin(submissions, eq(submissions.id, files.submissionId))
    .where(
      and(visible(accountId), eq(submissions.id, id), eq(files.id, fileId)),
    );
  if (!file) throw missing();
  return privateDownload(file);
}
export async function complete(id: string, actor: AuthContext) {
  return getDb().transaction(async (tx) => {
    await lockOperator(tx, actor);
    const [row] = await tx
      .update(submissions)
      .set({
        status: "COMPLETED",
        handledBy: actor.userId,
        handledAt: new Date(),
      })
      .where(and(eq(submissions.id, id), eq(submissions.status, "PENDING")))
      .returning();
    if (!row) {
      const [prior] = await tx
        .select()
        .from(submissions)
        .where(eq(submissions.id, id));
      if (!prior) throw missing();
      return prior;
    }
    await audit(
      tx,
      actor.userId,
      "ORDER",
      "submission_complete",
      id,
      undefined,
      {},
      row.accountId,
    );
    return row;
  });
}
