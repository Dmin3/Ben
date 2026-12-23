import { readManagement } from "./management";
import { readableFiles } from "./files";
import { and, asc, desc, eq, ilike, inArray, or, lte } from "drizzle-orm";
import type { NextRequest } from "next/server";
import type { z } from "zod";
import { getDb } from "@/db/client";
import {
  oemProducts,
  accounts,
  factories,
  orderEvents,
  orderFiles,
  users,
  workOrders as orders,
} from "@/db/schema";
import { requireAuth } from "@/lib/auth/request-auth";
import type { AuthContext } from "@/lib/auth/types";
import { AppError } from "@/lib/http";
import { notifyReply } from "@/lib/operations/order-alerts";
import { audit } from "@/lib/operations/audit";
import { like, lockOperator, offset } from "@/lib/operations/core";
import { orderDetail } from "@/lib/purchase/orders";
import { payloads, readDetails } from "./details";
import { matchingFactory, orderSummary } from "./summary";
import { present } from "./intake";
import { orderConditions, orderCounts } from "./list-filters";
import { filters, transition, type Command } from "./workflow";

export async function customer(req: NextRequest) {
  const actor = await requireAuth(req);
  if (!["MAIN", "SUB"].includes(actor.accountRole))
    throw new AppError(403, "CUSTOMER_REQUIRED", "고객 전용 기능입니다.");
  return actor;
}
export function scope(id: string, accountId?: string) {
  return and(eq(orders.id, id), accountId ? eq(orders.accountId, accountId) : undefined);
}
export const missing = () => new AppError(404, "ORDER_NOT_FOUND", "주문을 찾을 수 없습니다.");
export async function list(q: z.output<typeof filters>, customerId?: string) {
  const accountId = customerId ?? q.accountId;
  const base = and(
    accountId ? eq(orders.accountId, accountId) : undefined,
    q.kind ? eq(orders.kind, q.kind) : undefined,
    q.stage ? eq(orders.stage, q.stage) : undefined,
    q.status ? inArray(orders.status, q.status) : undefined,
    q.factoryId ? and(eq(orders.factoryId, q.factoryId), customerId ? matchingFactory(orders.factoryId, customerId) : undefined) : undefined,
    q.managerId ? or(eq(orders.managerId, q.managerId), eq(orders.assistantId, q.managerId)) : undefined,
    q.q
      ? or(
          ilike(orders.orderCode, like(q.q)),
          ilike(orders.productName, like(q.q)),
          ilike(accounts.name, like(q.q)),
        )
      : undefined,
  );
  const db = getDb();
  const join = eq(accounts.id, orders.accountId);
  const conditions = orderConditions(!!customerId);
  const filter = q.filter ?? "all";
  const where = and(base, conditions[filter]);
  const [rows, [counts]] = await Promise.all([
    db
      .select({ order: orders, details: payloads.details, customerName: accounts.name })
      .from(orders)
      .innerJoin(accounts, join)
      .innerJoin(payloads, eq(payloads.orderId, orders.id))
      .where(where)
      .orderBy(...(!customerId && q.sort === "customer" ? [asc(accounts.name), asc(accounts.id)] : []), desc(orders.createdAt), desc(orders.id))
      .limit(q.pageSize)
      .offset(offset(q)),
    db.select(orderCounts(conditions)).from(orders).innerJoin(accounts, join)
      .innerJoin(payloads, eq(payloads.orderId, orders.id)).where(base),
  ]);
  const summarize = await orderSummary(
    db,
    rows.map((r) => r.order),
    customerId,
  );
  return {
    items: rows.map(({ order, details, customerName }) => ({
      ...present(order, details, !customerId),
      ...summarize(order),
      customerName,
    })),
    total: counts[filter],
    counts,
    page: q.page,
    pageSize: q.pageSize,
  };
}
export async function detail(id: string, accountId?: string) {
  const db = getDb();
  const [row] = await db.select().from(orders).where(scope(id, accountId));
  if (!row) throw missing();
  const [summarize, history, files, purchase] = await Promise.all([
    orderSummary(db, [row], accountId),
    db
      .select()
      .from(orderEvents)
      .where(and(eq(orderEvents.orderId, id), lte(orderEvents.version, row.version)))
      .orderBy(asc(orderEvents.version)),
    db
      .select({ id: orderFiles.id, name: orderFiles.name, type: orderFiles.type,
        uploadedBy:orderFiles.uploadedBy, category:orderFiles.category, current:orderFiles.current,
        visible:orderFiles.visible, revision:orderFiles.revision, createdAt:orderFiles.createdAt,
        ...(!accountId ? {replacesId:orderFiles.replacesId} : {}) })
      .from(orderFiles)
      .where(and(eq(orderFiles.orderId, id),readableFiles(accountId))).orderBy(desc(orderFiles.createdAt)),
    row.purchaseId ? orderDetail(row.purchaseId, row.accountId) : null,
  ]);
  return {
    ...present(row, await readDetails(db, id), !accountId),
    ...summarize(row),
    purchase,
    ...(!accountId ? {management:await readManagement(id)} : {}),
    files,
    history: history.map((e) => ({ ...e, actorId: accountId ? undefined : e.actorId })),
  };
}
export async function change(actor: AuthContext, id: string, cmd: Command) {
  const customerReply = cmd.action === "reply";
  return getDb().transaction(async (tx) => {
    if (!customerReply) await lockOperator(tx, actor);
    const [row] = await tx
      .select()
      .from(orders)
      .where(scope(id, customerReply ? actor.accountId : undefined))
      .for("update");
    if (!row) throw missing();
    const details = await readDetails(tx, id);
    const [previous] =
      cmd.action === "restore" && row.status === "rejected"
        ? await tx
            .select({ status: orderEvents.status })
            .from(orderEvents)
            .where(
              and(
                eq(orderEvents.orderId, id),
                eq(orderEvents.version, row.version - 1),
                eq(orderEvents.stage, row.stage),
              ),
            )
        : [];
    const updates = transition(row, cmd, previous?.status);
    if ("managerId" in cmd) {
      const ids = cmd.assistantId ? [cmd.managerId, cmd.assistantId] : [cmd.managerId];
      const staff = await tx
        .select({ id: users.id })
        .from(users)
        .where(
          and(
            inArray(users.id, ids),
            inArray(users.systemRole, ["BEN_ADMIN", "SUPER_ADMIN"]),
            eq(users.status, "ACTIVE"),
          ),
        );
      if (staff.length !== ids.length)
        throw new AppError(400, "INVALID_MANAGER", "활성 운영자만 배정 가능합니다.");
      if (cmd.factoryId) {
        const [factory] = await tx
          .select({ id: factories.id })
          .from(factories)
          .where(and(eq(factories.id, cmd.factoryId), eq(factories.status, "ACTIVE")));
        if (!factory) throw new AppError(400, "INVALID_FACTORY", "공장 정보를 확인해 주세요.");
      }
    }
    if (cmd.action === "approve" && row.kind === "production" && !row.oemProductId) {
      const [product] = await tx
        .insert(oemProducts)
        .values({
          accountId: row.accountId,
          name: row.productName,
          category: details.category as string,
          origin: "first",
          factoryId: cmd.factoryId === undefined ? row.factoryId : cmd.factoryId,
        })
        .returning();
      updates.oemProductId = product.id;
    }
    const [saved] = await tx
      .update(orders)
      .set({ ...updates, version: row.version + 1, updatedAt: new Date() })
      .where(eq(orders.id, id))
      .returning();
    const message = "message" in cmd ? cmd.message : undefined;
    await tx.insert(orderEvents).values({
      orderId: id,
      actorId: actor.userId,
      action: cmd.action,
      stage: saved.stage,
      status: saved.status,
      version: saved.version,
      shipDate: saved.shipDate,
      qcRequested: saved.qcRequested,
      message,
    });
    if (customerReply) await notifyReply(tx, saved);
    else await audit(tx, actor.userId, "ORDER", cmd.action, id, message, updates, row.accountId);
    const summarize = await orderSummary(tx, [saved], customerReply ? actor.accountId : undefined);
    return { ...present(saved, details, !customerReply), ...summarize(saved) };
  });
}
