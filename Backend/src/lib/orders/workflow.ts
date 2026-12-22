import { z } from "zod";
import type { workOrders } from "@/db/schema";
import { AppError } from "@/lib/http";
import { seoulDate } from "@/lib/seoul-date";
import { paging, reason } from "@/lib/operations/core";

export type Order = typeof workOrders.$inferSelect;
const shippingSteps = ["outbound", "customs", "delivery"];
export const stages = {
  production: ["sample", "mass", "inbound", "inspection", ...shippingSteps],
  logistics: ["inbound", "check", ...shippingSteps],
  purchase: ["order", "inbound", "inspection", ...shippingSteps],
};
export function progress(order: Pick<Order, "kind" | "stage" | "status">) {
  const steps = stages[order.kind];
  const step = steps.indexOf(order.stage);
  return {
    step,
    steps,
    progress: order.status === "completed" ? 100 : Math.round((step / steps.length) * 100),
  };
}

const label = z.string().trim().min(1).max(160);
const common = {
  requestKey: z.uuid(),
  productName: label,
  destination: z.string().trim().min(1).max(500),
  shipping: z.enum(["sea", "air", "express", "recommend"]),
  memo: z.string().max(4000).optional(),
  internalCode: z.string().trim().max(100).optional(),
};
const quantities = z
  .array(z.strictObject({ color: label, size: label, qty: z.number().int().positive().max(1000000) }))
  .min(1)
  .max(500);
export const intake = z.discriminatedUnion("kind", [
  z.strictObject({
    ...common,
    kind: z.literal("production"),
    category: label,
    dueDate: z.iso.date(),
    oemProductId: z.uuid().optional(),
    process: z.enum(["sample", "reorder"]),
    factory: label.optional(),
    inspection: z.string().max(2000).optional(),
    quantities,
  }),
  z
    .strictObject({
      ...common,
      kind: z.literal("logistics"),
      supplier: label.optional(),
      factory: label.optional(),
      category: label.optional(),
      process: z.enum(["sample", "reorder"]).optional(),
      inspection: z.string().max(2000).optional(),
      trackingNumber: label.optional(),
      boxes: z.number().int().positive().max(1000000).optional(),
      weightKg: z.number().positive().max(1e7).optional(),
      cbm: z.number().positive().max(1e6).optional(),
      dueDate: z.iso.date().optional(),
      quantities: quantities.optional(),
    })
    .refine((v) => !!v.supplier || !!v.factory, "발송처가 필요합니다."),
]);
export const filters = paging.extend({
  sort: z.enum(["created", "customer"]).optional(),
  accountId: z.uuid().optional(),
  managerId: z.uuid().optional(),
  kind: z.enum(["production", "purchase", "logistics"]).optional(),
  stage: label.optional(),
  factoryId: z.uuid().optional(),
  status: z.string().max(120).transform(v => v.split(",")).pipe(
    z.array(z.enum(["pending", "needs_info", "active", "completed", "rejected"])).min(1).max(5)
  ).optional(),
  filter: z.enum(["all", "delayed", "ship_today", "needs_check", "waiting", "normal", "shipping",
    "quote_pending", "inbound_pending", "in_progress"]).optional(),
});
const version = z.number().int().nonnegative();
const assignment = {
  managerId: z.uuid(),
  assistantId: z.uuid().nullable().default(null),
  factoryId: z.uuid().nullable().optional(),
};
export const reply = z.strictObject({
  version,
  action: z.literal("reply").default("reply"),
  message: reason,
});
export const command = z.discriminatedUnion("action", [
  z.strictObject({ version, action: z.literal("schedule"), shipDate: z.iso.date().nullable() }),
  z.strictObject({ version, action: z.literal("request_qc"), message: reason }),
  z.strictObject({ version, action: z.literal("assign"), ...assignment }),
  z.strictObject({ version, action: z.literal("approve"), ...assignment }),
  z.strictObject({
    version,
    action: z.literal("quote"),
    quoteCny: z
      .string()
      .regex(/^(?:0|[1-9]\d{0,15})(?:\.\d{1,2})?$/)
      .refine((v) => Number(v) > 0),
  }),
  z.strictObject({ version, action: z.enum(["request_info", "reject", "restore"]), message: reason }),
  z.strictObject({ version, action: z.enum(["advance", "complete", "revert"]), message: reason.optional() }),
]);
export type Command = z.output<typeof command> | z.output<typeof reply>;
export function transition(
  order: Pick<Order, "kind" | "stage" | "status" | "version" | "qcRequested" | "shipDate" | "quoteCny">,
  cmd: Command,
  priorStatus?: string,
): Partial<Order> {
  if (order.version !== cmd.version) throw new AppError(409, "STALE_ORDER", "주문을 다시 조회해 주세요.");
  const { status, stage, kind } = order;
  // Rejection freezes the stage, quote, schedule and outstanding QC request.
  if (
    cmd.action === "restore" &&
    status === "rejected" &&
    priorStatus &&
    ["pending", "needs_info", "active"].includes(priorStatus)
  ) {
    return { status: priorStatus };
  }
  const next = stages[kind][stages[kind].indexOf(stage) + 1];
  if (status !== "completed" && status !== "rejected") {
    switch (cmd.action) {
      case "assign":
      case "approve":
        if (cmd.action === "approve" && status !== "pending") break;
        if (cmd.managerId === cmd.assistantId || (cmd.factoryId && kind !== "production"))
          throw new AppError(400, "INVALID_ASSIGNMENT", "배정 정보를 확인해 주세요.");
        return {
          managerId: cmd.managerId,
          assistantId: cmd.assistantId,
          factoryId: cmd.factoryId,
          ...(cmd.action === "approve"
            ? { status: "active", stage: kind === "production" ? "mass" : stage }
            : {}),
        };
      case "schedule":
        if (cmd.shipDate && cmd.shipDate < seoulDate())
          throw new AppError(400, "PAST_SHIP_DATE", "출고 예정일은 오늘 이후로 지정해 주세요.");
        if (status === "active" && !["customs", "delivery"].includes(stage))
          return { shipDate: cmd.shipDate };
        break;
      case "request_qc":
        if (status === "active" && ["inspection", "check"].includes(stage) && !order.qcRequested)
          return { qcRequested: true };
        break;
      case "request_info":
        if (status === "pending") return { status: "needs_info" };
        break;
      case "reply":
        if (status === "active" && order.qcRequested) return { qcRequested: false };
        if (status === "needs_info") return { status: "pending" };
        break;
      case "reject":
        if (["pending", "needs_info", "active"].includes(status)) return { status: "rejected" };
        break;
      case "quote":
        if (status === "active" && stage === "mass") return { quoteCny: cmd.quoteCny };
        break;
      case "revert": {
        const index = stages[kind].indexOf(stage);
        if (status === "active" && index > 0) return { stage: stages[kind][index - 1], qcRequested: false };
        break;
      }
      case "advance":
        if (status === "active" && kind === "production" && (stage === "sample" || stage === "mass")) {
          if (!order.shipDate) throw new AppError(409, "SHIP_DATE_REQUIRED", "출고 예정일을 먼저 저장해 주세요.");
          if (stage === "mass" && !order.quoteCny) throw new AppError(409, "QUOTE_REQUIRED", "견적을 먼저 저장해 주세요.");
        }
        if (status === "active" && next) return { stage: next, qcRequested: false };
        break;
      case "complete":
        if (status === "active" && stage === "delivery") return { status: "completed" };
    }
  }
  throw new AppError(409, "INVALID_ORDER_ACTION", "현재 단계에서 실행할 수 없습니다.");
}
