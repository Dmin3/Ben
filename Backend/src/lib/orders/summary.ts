import { and, eq, inArray, sql, type SQLWrapper } from "drizzle-orm";
import type { getDb } from "@/db/client";
import { orderFiles, accountFactories, factories, purchaseOrderItems as items, users } from "@/db/schema";
import type { Tx } from "@/lib/operations/core";
import type { Order } from "./workflow";

type Db = Tx | ReturnType<typeof getDb>;
const unique = (values: (string | null)[]) => [...new Set(values.filter((v): v is string => v !== null))];

// Apply the same visibility rules to factory searches as to displayed names.
export function matchingFactory(id: SQLWrapper, customer?: string, pattern?: string) {
  const linked = customer ? sql`and f.status = 'ACTIVE' and exists (
    select 1 from ${accountFactories} af where af.factory_id = f.id
      and af.account_id = ${customer} and af.status = 'ACTIVE')` : sql.empty();
  return sql`exists (select 1 from ${factories} f where f.id = ${id}
    ${linked} ${pattern ? sql`and f.name ilike ${pattern}` : sql.empty()})`;
}

export async function factoryLookup(db: Db, rows: { factoryId: string | null }[], customerId?: string) {
  const ids = unique(rows.map((r) => r.factoryId));
  const query = db.select({ id: factories.id, name: factories.name }).from(factories);
  const visible = !ids.length
    ? []
    : customerId
      ? await query
          .innerJoin(accountFactories, eq(accountFactories.factoryId, factories.id))
          .where(
            and(
              inArray(factories.id, ids),
              eq(factories.status, "ACTIVE"),
              eq(accountFactories.accountId, customerId),
              eq(accountFactories.status, "ACTIVE"),
            ),
          )
      : await query.where(inArray(factories.id, ids));
  const names = new Map(visible.map((f) => [f.id, f.name]));
  return (id: string | null) => ({
    factoryId: id && names.has(id) ? id : null,
    factoryName: id ? (names.get(id) ?? null) : null,
  });
}

export async function purchaseSummary(db: Db, ids: string[]) {
  const groups = ids.length
    ? await db
        .select({
          orderId: items.orderId,
          totalQuantity: sql<number>`sum(${items.quantity})`.mapWith(Number),
          purchaseItemCount: sql<number>`count(distinct ${items.productId})::int`,
          productNumbers: sql<
            string[]
          >`json_agg(distinct ${items.snapshot}->>'productNumber' order by ${items.snapshot}->>'productNumber')`.mapWith((value):string[]=>typeof value==='string'?JSON.parse(value):value),
        })
        .from(items)
        .where(inArray(items.orderId, ids))
        .groupBy(items.orderId)
    : [];
  const lookup = new Map(groups.map((row) => [row.orderId, row]));
  return (id: string | null) => {
    const group = id ? lookup.get(id) : undefined;
    return { totalQuantity: group?.totalQuantity ?? 0, purchaseItemCount: group?.purchaseItemCount ?? 0, productNumbers: group?.productNumbers ?? [] };
  };
}

// Fetch related display data in batches, independent of the number of orders on the page.
export async function orderSummary(db: Db, rows: Order[], customerId?: string) {
  const staffIds = unique(rows.flatMap((r) => [r.managerId, r.assistantId]));
  const purchaseIds = unique(rows.map((r) => r.purchaseId));
  const [factory, staff, purchase, materials] = await Promise.all([
    factoryLookup(db, rows, customerId),
    staffIds.length
      ? db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, staffIds))
      : [],
    purchaseSummary(db, purchaseIds),
    rows.length ? db.selectDistinct({id:orderFiles.orderId, category:orderFiles.category}).from(orderFiles)
      .where(and(inArray(orderFiles.orderId,rows.map(r=>r.id)),eq(orderFiles.uploadedBy,"ADMIN"),eq(orderFiles.current,true),eq(orderFiles.visible,true))) : [],
  ]);
  const names = new Map(staff.map((u) => [u.id, u.name]));
  return (row: Order) => {
    return {
      ...factory(row.factoryId),
      managerName: row.managerId ? (names.get(row.managerId) ?? null) : null,
      assistantName: row.assistantId ? (names.get(row.assistantId) ?? null) : null,
      publicFileKinds: materials.filter(m=>m.id===row.id).map(m=>m.category).sort(),
      ...(row.purchaseId ? purchase(row.purchaseId) : {purchaseItemCount:0, productNumbers:[]}),
    };
  };
}
