import { nextOrderCode } from "./code";
import { orderSummary } from "./summary";
import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "@/db/client";
import { oemProducts, orderEvents, purchaseOrders, workOrders as orders } from "@/db/schema";
import type { AuthContext } from "@/lib/auth/types";
import { AppError } from "@/lib/http";
import type { Tx } from "@/lib/operations/core";
import { lockAccount } from "@/lib/purchase/cart";
import { insertDetails, readDetails } from "./details";
import { intake, progress, stages, type Order } from "./workflow";

async function register(tx: Tx, values: typeof orders.$inferInsert) {
  const [row] = await tx.insert(orders).values(values).returning();
  await tx.insert(orderEvents).values({
    orderId: row.id,
    actorId: row.createdBy,
    action: "create",
    stage: row.stage,
    status: row.status,
    version: 0,
  });
  return row;
}
export async function recordPurchase(tx: Tx, p: typeof purchaseOrders.$inferSelect) {
  await register(tx, {
    id: p.id,
    purchaseId: p.id,
    kind: "purchase",
    orderCode: p.orderCode,
    accountId: p.accountId,
    createdBy: p.createdBy,
    requestKey: p.requestKey,
    requestHash: p.requestHash,
    stage: "order",
    status: "active",
    productName: "사입 주문",

    createdAt: p.createdAt,
  });
}
export function present(row: Order, details: Record<string, unknown>, admin = false) {
  const { id, kind, orderCode, productName, status, stage, quoteCny, version, createdAt, updatedAt } = row;
  return {
    ...(kind==="purchase" ? {dueDate: details.dueDate ?? null} : {}),
    shipDate: row.shipDate,
    qcRequested: row.qcRequested,
    oemProductId: row.oemProductId,
    quoteStatus: kind === "production" && stage === "mass" ? (quoteCny ? "quoted" : "pending") : null,
    id,
    kind,
    orderCode,
    productName,
    productNameCode: kind==="purchase" && productName==="사입 주문" ? "PURCHASE_ORDER" : null,
    details,
    status,
    stage,
    quoteCny,
    version,
    createdAt,
    updatedAt,
    ...progress(row),
    ...(admin
      ? {
          accountId: row.accountId,
          createdBy: row.createdBy,
          managerId: row.managerId,
          assistantId: row.assistantId,
          factoryId: row.factoryId,
        }
      : {}),
  };
}
export async function create(actor: AuthContext, input: z.output<typeof intake>) {
  const { requestKey, kind, productName } = input;
  const requestHash = createHash("sha256")
    .update(JSON.stringify([actor.userId, input]))
    .digest("hex");
  return getDb().transaction(async (tx) => {
    await lockAccount(tx, actor.accountId);
    const [prior] = await tx
      .select()
      .from(orders)
      .where(
        and(eq(orders.accountId, actor.accountId), eq(orders.kind, kind), eq(orders.requestKey, requestKey)),
      );
    if (prior) {
      if (prior.requestHash !== requestHash)
        throw new AppError(409, "ORDER_KEY_REUSED", "다른 주문에 사용된 요청 키입니다.");
      return {
        ...present(prior, await readDetails(tx, prior.id)),
        ...(await orderSummary(tx, [prior], actor.accountId))(prior),
      };
    }
    const oemProductId = input.kind === "production" ? input.oemProductId : undefined;
    if (oemProductId) {
      const [product] = await tx
        .select()
        .from(oemProducts)
        .where(
          and(
            eq(oemProducts.id, oemProductId),
            eq(oemProducts.accountId, actor.accountId),
            eq(oemProducts.visible, true),
          ),
        )
        .for("share");
      if (!product) throw new AppError(404, "OEM_NOT_FOUND", "제작상품을 확인해 주세요.");
    }
    const row = await register(tx, {
      oemProductId,
      accountId: actor.accountId,
      createdBy: actor.userId,
      kind,
      productName,

      orderCode: await nextOrderCode(tx),
      requestKey,
      requestHash,
      stage: stages[kind][0],
      status: "pending",
    });
    await insertDetails(tx, row.id, input);
    return {
      ...present(row, await readDetails(tx, row.id)),
      ...(await orderSummary(tx, [row], actor.accountId))(row),
    };
  });
}
