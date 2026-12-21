import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db/client";
import { orderEvents as events, workOrders as orders, users, operatorNotifications } from "@/db/schema";
import type { Order } from "@/lib/orders/workflow";
import type { Tx } from "./core";

// The immutable event ID is also the customer's notification ID.
const actions = [
  "request_info",
  "request_qc",
  "reject",
  "restore",
  "approve",
  "quote",
  "advance",
  "revert",
  "complete",
  "schedule",
];
export function customerEvents(accountId: string) {
  return and(eq(orders.accountId, accountId), inArray(events.action, actions));
}
export function orderAlerts(accountId: string, limit: number, offset: number) {
  return getDb()
    .select({
      id: events.id,
      orderId: orders.id,
      orderCode: orders.orderCode,
      kind: orders.kind,
      productName: orders.productName,
      action: events.action,
      message: events.message,
      stage: events.stage,
      status: events.status,
      shipDate: events.shipDate,
      createdAt: events.createdAt,
    })
    .from(events)
    .innerJoin(orders, eq(orders.id, events.orderId))
    .where(customerEvents(accountId))
    .orderBy(desc(events.createdAt), desc(events.id))
    .limit(limit)
    .offset(offset);
}
export async function notifyReply(tx: Tx, order: Order) {
  const assigned = [order.managerId, order.assistantId].filter((id): id is string => !!id);
  const active = and(eq(users.status, "ACTIVE"), inArray(users.systemRole, ["BEN_ADMIN", "SUPER_ADMIN"]));
  const staff = await tx.select({ id: users.id }).from(users).where(active);
  const targets = staff.filter((u) => assigned.includes(u.id));
  const recipients = targets.length ? targets : staff;
  if (recipients.length)
    await tx.insert(operatorNotifications).values(
      recipients.map((u) => ({
        userId: u.id,
        type: "ORDER_REPLY",
        resourceId: order.id,
        message: order.orderCode + " 고객 답변이 등록되었습니다.",
      })),
    );
}
