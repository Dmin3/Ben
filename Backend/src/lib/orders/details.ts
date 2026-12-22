import { eq } from "drizzle-orm";
import { date, jsonb, pgView, text, uuid } from "drizzle-orm/pg-core";
import { getDb } from "@/db/client";
import { productionOrders, logisticsOrders } from "@/db/schema";
import type { Tx } from "@/lib/operations/core";
import type { z } from "zod";
import type { intake } from "./workflow";

// Migration 0018 projects the original API object without persisting a second copy.
export const payloads = pgView("order_detail_payloads", {
  orderId: uuid("order_id").notNull(),
  dueDate: date("due_date"),
  internalCode: text("internal_code"),
  factory: text("factory"),
  quantities: jsonb("quantities"),
  details: jsonb("details").$type<Record<string, unknown>>().notNull(),
}).existing();

export async function readDetails(db: Tx | ReturnType<typeof getDb>, id: string) {
  const [payload] = await db
    .select({ details: payloads.details })
    .from(payloads)
    .where(eq(payloads.orderId, id));
  if (!payload) throw new Error("Missing order detail");
  return payload.details;
}

export async function insertDetails(tx: Tx, orderId: string, input: z.output<typeof intake>, replace = false) {
  const shared = {
    orderId,
    destination: input.destination,
    shipping: input.shipping,
    memo: input.memo ?? null,
    internalCode: input.internalCode ?? null,
    factory: input.factory ?? null,
    inspection: input.inspection ?? null,
  };
  if (input.kind === "production") {
    const values = {
      ...shared,
      category: input.category ?? null,
      dueDate: input.dueDate ?? null,
      process: input.process ?? null,
      requestedOemId: input.oemProductId ?? null,
      quantities: input.quantities ?? null,
    };
    if (replace) await tx.update(productionOrders).set(values).where(eq(productionOrders.orderId, orderId));
    else await tx.insert(productionOrders).values(values);
  } else {
    const values = {
      ...shared,
      supplier: input.supplier ?? null,
      category: input.category ?? null,
      process: input.process ?? null,
      trackingNumber: input.trackingNumber ?? null,
      boxes: input.boxes ?? null,
      weightKg: input.weightKg ?? null,
      cbm: input.cbm ?? null,
      dueDate: input.dueDate ?? null,
      quantities: input.quantities ?? null,
    };
    if (replace) await tx.update(logisticsOrders).set(values).where(eq(logisticsOrders.orderId, orderId));
    else await tx.insert(logisticsOrders).values(values);
  }
}
