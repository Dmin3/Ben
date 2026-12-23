import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client";
import { orderEvents, orderFiles, workOrders } from "@/db/schema";
import type { AuthContext } from "@/lib/auth/types";
import { AppError } from "@/lib/http";
import { audit } from "@/lib/operations/audit";
import { lockOperator, type Tx } from "@/lib/operations/core";
import { cleanupObject } from "@/lib/storage/objects";
import { insertDetails, readDetails } from "./details";
import { missing, scope } from "./service";
import { intake, type Order } from "./workflow";

export const orderPatch = z.strictObject({
  version: z.number().int().nonnegative(),
  productName: z.string().trim().min(1).max(160).optional(),
  details: z.record(z.string(),z.unknown()).optional(),
}).refine(v => v.productName !== undefined || Object.keys(v.details ?? {}).length > 0);

async function lockEditable(tx: Tx, actor: AuthContext, id: string, version: number, admin: boolean) {
  if (admin) await lockOperator(tx, actor);
  const [row] = await tx.select().from(workOrders).where(scope(id,admin ? undefined : actor.accountId)).for("update");
  if (!row) throw missing();
  if (row.version !== version) throw new AppError(409,"STALE_ORDER","새로고침 후 다시 시도하세요.");
  const allowed = admin ? row.status === "active" : ["pending","needs_info"].includes(row.status);
  if (!allowed || row.kind === "purchase") throw new AppError(409,"ORDER_LOCKED","이 단계에서는 수정할 수 없습니다.");
  return row;
}

async function record(tx: Tx, row: Order, actor: AuthContext, action: string, productName = row.productName, priorDueDate?: string) {
  const version = row.version + 1;
  await tx.update(workOrders).set({version, productName, updatedAt:new Date()}).where(eq(workOrders.id,row.id));
  await tx.insert(orderEvents).values({orderId:row.id, actorId:actor.userId, action, version, priorDueDate,
    stage:row.stage, status:row.status, shipDate:row.shipDate, qcRequested:row.qcRequested});
  return {id:row.id,version};
}

export function editOrder(actor: AuthContext, id: string, patch: z.output<typeof orderPatch>, admin: boolean) {
  return getDb().transaction(async tx => {
    const row = await lockEditable(tx,actor,id,patch.version,admin);
    const details = await readDetails(tx,id);
    const priorDueDate = typeof details.dueDate === "string" ? details.dueDate : undefined;
    const fields = Object.keys(patch.details ?? {});
    for (const key of fields) {
      if (["oemProductId","requestKey","kind","productName","__proto__","constructor","prototype"].includes(key))
        throw new AppError(400,"INVALID_FIELD","수정할 수 없는 항목입니다.");
      const value = patch.details?.[key];
      if (value === null && ["memo","internalCode","factory","inspection",...(row.kind === "logistics" ?
        ["supplier","category","process","trackingNumber","boxes","weightKg","cbm","dueDate","quantities"] : [])].includes(key)) delete details[key];
      else details[key] = value;
    }
    const input = intake.parse({...details,kind:row.kind,requestKey:row.requestKey,productName:patch.productName ?? row.productName});
    await insertDetails(tx,id,input,true);
    if (patch.productName) fields.push("productName");
    if (admin) await audit(tx,actor.userId,"ORDER","edit",id,undefined,{fields},row.accountId);
    return record(tx,row,actor,admin ? "admin_edit" : "customer_edit",input.productName,priorDueDate);
  });
}

export async function removeAttachment(actor: AuthContext,id:string,fileId:string,version:number) {
  const {key,result} = await getDb().transaction(async tx => {
    const row = await lockEditable(tx,actor,id,version,false);
    const [file] = await tx.delete(orderFiles).where(and(eq(orderFiles.orderId,id),eq(orderFiles.id,fileId),eq(orderFiles.uploadedBy,"CUSTOMER"))).returning();
    if (!file) throw new AppError(404,"FILE_NOT_FOUND","첨부파일이 없습니다.");
    return {key:file.objectKey,result:await record(tx,row,actor,"delete_attachment")};
  });
  await cleanupObject(key);
  return result;
}
