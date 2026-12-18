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

export async function insertDetails(tx: Tx, orderId: string, input: z.output<typeof intake>) {
  const shared = {
    orderId,
    destination: input.destination,
    shipping: input.shipping,
    memo: input.memo,
    internalCode: input.internalCode,
    factory: input.factory,
    inspection: input.inspection,
  };
  if (input.kind === "production") {
    await tx
      .insert(productionOrders)
      .values({
        ...shared,
        category: input.category,
        dueDate: input.dueDate,
        process: input.process,
        requestedOemId: input.oemProductId,
        quantities: input.quantities,
      });
  } else {
    await tx
      .insert(logisticsOrders)
      .values({
        ...shared,
        supplier: input.supplier,
        category: input.category,
        process: input.process,
        trackingNumber: input.trackingNumber,
        boxes: input.boxes,
        weightKg: input.weightKg,
        cbm: input.cbm,
        dueDate: input.dueDate,
        quantities: input.quantities,
      });
  }
}
