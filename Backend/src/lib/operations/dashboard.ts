import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { payloads } from "@/lib/orders/details";
import { getDb } from "@/db/client";
import { workOrders as orders } from "@/db/schema";
import { progress, stages, type Order } from "@/lib/orders/workflow";

import { seoulDate } from "@/lib/seoul-date";
export { seoulDate };
function emptySteps() {
  return {
    production: stages.production.map(() => 0),
    purchase: stages.purchase.map(() => 0),
    logistics: stages.logistics.map(() => 0),
  };
}
const emptyFilters = () => ({
  quote_pending: 0,
  inbound_pending: 0,
  needs_check: 0,
  in_progress: 0,
  shipping: 0,
});
type Filter = keyof ReturnType<typeof emptyFilters>;
type Todo = { type: string; orderId: string | null; title: string; meta: string; id: string };
export async function customerHome(accountId: string, balance: string) {
  const today = seoulDate();
  const rows = await getDb()
    .select({
      id: orders.id,
      orderCode: orders.orderCode,
      kind: orders.kind,
      name: orders.productName,
      stage: orders.stage,
      status: orders.status,
      quoteCny: orders.quoteCny,
      qcRequested: orders.qcRequested,
      shipDate: orders.shipDate,
      dueDate: payloads.dueDate,
      factory: payloads.factory,
      quantity: sql<number | null>`case when ${orders.kind}='purchase' then
      (select sum(quantity) from purchase_order_items where order_id=${orders.purchaseId})
      else (select sum((v->>'qty')::int) from jsonb_array_elements(${payloads.quantities}) v) end`.mapWith(
        Number,
      ),
    })
    .from(orders)
    .innerJoin(payloads, eq(payloads.orderId, orders.id))
    .where(and(eq(orders.accountId, accountId), inArray(orders.status, ["pending", "needs_info", "active"])))
    .orderBy(desc(orders.updatedAt), desc(orders.id));
  const stepCounts = emptySteps(),
    kindCounts = { all: rows.length, production: 0, logistics: 0, purchase: 0 };
  const filterCounts = {
    all: emptyFilters(),
    production: emptyFilters(),
    purchase: emptyFilters(),
    logistics: emptyFilters(),
  };
  const todos: Todo[] = [];
  const items = rows.map((row) => {
    const { kind, stage, status: workflowStatus, orderCode, id, name } = row;
    const pct = progress(row);
    kindCounts[kind]++;
    if (workflowStatus === "active") stepCounts[kind][pct.step]++;
    const delayed = workflowStatus === "active" && !!row.dueDate && row.dueDate < today;
    const needs = workflowStatus === "needs_info" || row.qcRequested;
    const shipping = ["outbound", "customs", "delivery"].includes(stage);
    const quote = stage === "mass" && !row.quoteCny;
    const inbound = stage === "inbound";
    const status = needs
      ? "needs_check"
      : delayed
        ? "delayed"
        : workflowStatus === "pending"
          ? "reviewing"
          : quote
            ? "quote_pending"
            : shipping
              ? "shipping"
              : "normal";
    const filters: Filter[] = [];
    if (needs || delayed) filters.push("needs_check");
    if (quote) filters.push("quote_pending");
    if (inbound) filters.push("inbound_pending");
    if (shipping) filters.push("shipping");
    if (!filters.length && workflowStatus === "active") filters.push("in_progress");
    for (const f of filters) {
      filterCounts.all[f]++;
      filterCounts[kind][f]++;
    }
    if (needs)
      todos.push({
        id: "check:" + id,
        type: row.qcRequested ? "qc" : "info",
        orderId: id,
        title: name + (row.qcRequested ? " 검품 확인 요청" : " 추가 정보 요청"),
        meta: orderCode,
      });
    if (delayed)
      todos.push({
        id: "delay:" + id,
        type: "delay",
        orderId: id,
        title: name + " 납기 지연",
        meta: orderCode + " · " + row.dueDate,
      });
    return {
      ...row,
      productNameCode: row.kind==="purchase" && row.name==="사입 주문" ? "PURCHASE_ORDER" : null,
      ...pct,
      workflowStatus,
      status,
      delayed,
      filters,
      meta: [row.factory, row.quantity ? row.quantity + "개" : ""].filter(Boolean).join(" · "),
    };
  });
  if (balance.startsWith("-"))
    todos.push({
      id: "deposit:" + accountId,
      type: "deposit",
      orderId: null,
      title: "예치금 부족",
      meta: balance.slice(1) + " CNY",
    });
  return { today, stepCounts, kindCounts, filterCounts, todos, orders: items };
}

async function trading(today: string) {
  const db = getDb();
  const year = Number(today.slice(0, 4));
  const used = sql`select d.account_id,d.occurred_on,-d.amount amount from deposit_transactions d
    where d.amount<0 and d.reversal_of is null and d.occurred_on<=${today}::date
    and not exists(select 1 from deposit_transactions r where r.reversal_of=d.id)`;
  const [monthly, topCustomers] = await Promise.all([
    db.execute<{ month_number: number; prev: string; curr: string }>(sql`
      with used as (${used})
      select m as month_number,coalesce(sum(amount) filter(where extract(year from occurred_on)=${year - 1}),0)::text prev,
        coalesce(sum(amount) filter(where extract(year from occurred_on)=${year}),0)::text curr
      from generate_series(1,12) m left join used on extract(month from occurred_on)=m and occurred_on>=${year - 1 + "-01-01"}::date
      group by m order by m`),
    db.execute(sql`with used as (${used}), ranked as (
      select account_id,sum(amount) total from used where occurred_on>=${today}::date-29
      group by account_id order by total desc,account_id limit 20)
      select a.id,a.name,r.total::text amount,
        (select count(*)::int from work_orders w where w.account_id=a.id and w.status<>'rejected'
          and (w.created_at at time zone 'Asia/Seoul')::date between ${today}::date-29 and ${today}::date) orders
      from ranked r join accounts a on r.account_id=a.id order by r.total desc,a.id`),
  ]);
  return { currency: "CNY", year, monthly: monthly.map((m) => [m.prev, m.curr]), topCustomers };
}

export async function adminHome() {
  const today = seoulDate(),
    db = getDb();
  // Reconstruct yesterday's closing state from immutable versions, including historical shipment plans.
  const [groups, incoming, shortages, issues, amounts] = await Promise.all([
    db.execute<{
      period: string;
      kind: Order["kind"];
      stage: string;
      n: number;
      late: number;
      shipping: number;
    }>(sql`
      with changed as (
        select order_id,min(version) first_version,
          min(version) filter(where action in ('admin_edit','customer_edit')) first_edit
        from order_events where created_at >= (${today}::date::timestamp at time zone 'Asia/Seoul')
        group by order_id
      ), snapshots as (
        select 'today' period,w.kind,w.stage,w.ship_date,d.due_date due,${today}::date snapshot_day
        from work_orders w join order_detail_payloads d on w.id=d.order_id where w.status='active'
        union all
        select 'previous',w.kind,w.stage,w.ship_date,d.due_date,${today}::date-1
        from work_orders w join order_detail_payloads d on w.id=d.order_id
        where w.status='active' and not exists(select 1 from changed c where c.order_id=w.id)
        union all
        select 'previous',w.kind,p.stage,p.ship_date,
          case when c.first_edit is null then d.due_date else edit.prior_due_date end,${today}::date-1
        from changed c join order_events p on p.order_id=c.order_id and p.version=c.first_version-1
        join work_orders w on w.id=c.order_id join order_detail_payloads d on d.order_id=w.id
        left join order_events edit on edit.order_id=c.order_id and edit.version=c.first_edit
        where p.status='active'
      )
      select period,kind,stage,count(*)::int n,count(*) filter(where due<snapshot_day)::int late,
        count(*) filter(where ship_date=snapshot_day and stage not in ('customs','delivery'))::int shipping
      from snapshots group by period,kind,stage`),
    db.execute(sql`select w.id,w.order_code as "orderCode",a.name customer,w.created_at as "at",count(*) over()::int n
      from work_orders w join accounts a on a.id=w.account_id where w.status='pending' order by w.created_at desc,w.id limit 1`),
    db.execute(sql`select account_id id,a.name,sum(d.amount)::text balance,max(d.created_at) as "at",count(*) over()::int n
      from deposit_transactions d join accounts a on a.id=d.account_id group by account_id,a.name having sum(d.amount)<0
      order by max(d.created_at) desc,account_id limit 20`),
    db.execute(sql`select w.id,w.order_code as "orderCode",w.product_name title,a.name meta,w.updated_at as "at",
      case when w.status='pending' then 'new' when w.status='needs_info' or w.qc_requested then 'missing' else 'delay' end as type
      from work_orders w join accounts a on a.id=w.account_id join order_detail_payloads d on d.order_id=w.id where w.status in ('pending','needs_info')
      or (w.status='active' and (w.qc_requested or d.due_date<${today}))
      order by w.updated_at desc,w.id limit 20`),
    trading(today),
  ]);
  const stepCounts = emptySteps();
  for (const g of groups) if (g.period === "today") stepCounts[g.kind][stages[g.kind].indexOf(g.stage)] = g.n;
  function metric(key: "n" | "late" | "shipping") {
    const total = (period: string) => groups.reduce((sum, g) => sum + (g.period === period ? g[key] : 0), 0);
    const value = total("today");
    return { value, diff: value - total("previous") };
  }
  const latest = incoming[0];
  const allIssues = [
    ...issues,
    ...shortages.map((s) => ({
      id: s.id,
      type: "deposit",
      title: s.name,
      meta: s.balance + " CNY",
      at: s.at,
    })),
  ];
  return {
    today,
    stepCounts,
    newOrders: latest?.n ?? 0,
    lastIncoming: latest ?? null,
    active: metric("n"),
    delayed: metric("late"),
    shipToday: metric("shipping"),
    shortage: shortages[0]?.n ?? 0,
    issues: allIssues.sort((a, b) => Date.parse(String(b.at)) - Date.parse(String(a.at))).slice(0, 20),
    ...amounts,
  };
}
