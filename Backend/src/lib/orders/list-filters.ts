import { sql, type SQL } from "drizzle-orm";
import { workOrders as orders } from "@/db/schema";
import { seoulDate } from "@/lib/seoul-date";
import { payloads } from "./details";

// A delayed order can also need QC and be scheduled for today.
export function orderConditions(customer: boolean) {
  const today = seoulDate();
  const active = sql`${orders.status} = 'active'`;
  const delayed = sql`(${active} and coalesce(${payloads.dueDate} < ${today}::date, false))`;
  const needs = sql`(${orders.status} = 'needs_info' or (${active} and ${orders.qcRequested}))`;
  const ship = sql`${orders.stage} in ('outbound','customs','delivery')`;
  const quote = sql`(${active} and ${orders.stage} = 'mass' and ${orders.quoteCny} is null)`;
  const inbound = sql`(${active} and ${orders.stage} = 'inbound')`;
  const ordinary = sql`${active} and not ${needs} and not ${delayed} and not ${quote}`;
  return {
    all: sql`true`,
    delayed,
    ship_today: sql`${active} and ${orders.shipDate} = ${today}::date and ${orders.stage} not in ('customs','delivery')`,
    needs_check: customer ? sql`(${needs} or ${delayed})` : needs,
    waiting: sql`(${quote} or (${orders.kind} = 'logistics' and ${inbound}))`,
    normal: sql`${ordinary} and not (${ship})`,
    shipping: sql`${customer ? active : ordinary} and ${ship}`,
    quote_pending: quote,
    inbound_pending: inbound,
    in_progress: sql`${ordinary} and not ${inbound} and not (${ship})`,
  };
}

export function orderCounts(filters: ReturnType<typeof orderConditions>) {
  return Object.fromEntries(Object.entries(filters).map(([key, condition]) =>
    [key, sql<number>`count(*) filter (where ${condition})::int`]
  )) as Record<keyof typeof filters, SQL<number>>;
}
