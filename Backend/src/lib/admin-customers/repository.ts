import { certificateInfo } from "@/lib/certificates";
import { displayBusinessNumber } from "@/lib/business-number";
import { and, asc, count, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { getDb } from "@/db/client";
import { accountAddresses, accountContacts, accountManagementEvents, accountManagerAssignments,
  accountMembers, accounts, benStaffProfiles, depositTransactions, purchaseOrders, users } from "@/db/schema";
import { AppError } from "@/lib/http";
import type { CustomerQuery } from "./schemas";

const owner = alias(users, "customer_owner");
const manager = alias(users, "customer_manager");
const search = (q: string) => `%${q.replace(/[\\%_]/g, "\\$&")}%`;
const fields = {
  id: accounts.id, code: accounts.code, name: accounts.name, customerNo: accounts.customerNo,
  active: accounts.active, joinedAt: accounts.createdAt, memberLimit: accounts.memberLimit,
  owner: { userId: owner.id, name: owner.name, email: owner.email, phone: owner.phone },
  manager: { userId: manager.id, name: manager.name, email: manager.email, title: benStaffProfiles.title },
  memberCount: sql<number>`(select count(*)::int from account_members where account_id = ${accounts.id} and status = 'ACTIVE')`,
};
function customerRows() {
  return getDb().select(fields).from(accounts).innerJoin(owner, eq(owner.id, accounts.ownerUserId))
    .leftJoin(accountManagerAssignments, eq(accountManagerAssignments.accountId, accounts.id))
    .leftJoin(manager, eq(manager.id, accountManagerAssignments.managerUserId))
    .leftJoin(benStaffProfiles, eq(benStaffProfiles.userId, manager.id));
}
async function balances(ids: string[]) {
  if (!ids.length) return new Map<string,string>();
  const result = await getDb().select({id:depositTransactions.accountId,
    amount:sql<string>`sum(${depositTransactions.amount})::text`})
    .from(depositTransactions).where(inArray(depositTransactions.accountId,ids))
    .groupBy(depositTransactions.accountId);
  return new Map(result.map(row=>[row.id,row.amount]));
}

export async function listCustomers(query: CustomerQuery) {
  const where = and(eq(owner.systemRole, "USER"),
    query.status === "ALL" ? undefined : eq(accounts.active, query.status === "ACTIVE"),
    query.managerUserId ? eq(accountManagerAssignments.managerUserId, query.managerUserId) : undefined,
    query.q ? or(ilike(accounts.name, search(query.q)), ilike(accounts.code, search(query.q)),
      ilike(owner.name, search(query.q)), ilike(owner.email, search(query.q))) : undefined);
  const offset = (query.page - 1) * query.pageSize;
  const page = (ids?:string[]) => customerRows().where(ids ? inArray(accounts.id,ids) : where)
    .orderBy(desc(accounts.createdAt), asc(accounts.id)).limit(query.pageSize).offset(ids ? 0 : offset);
  async function load() {
    if (query.negativeBalance === "true") {
      // Page the aggregated balances once. A left join retains total on an empty page.
      const rows = await getDb().execute<{id:string|null; amount:string; total:number}>(sql`
        with negative as (
          select accounts.id,accounts.created_at,sum(d.amount)::text amount
          from accounts join users customer_owner on customer_owner.id=accounts.owner_user_id
          left join account_manager_assignments on account_manager_assignments.account_id=accounts.id
          join deposit_transactions d on d.account_id=accounts.id
          where ${where} group by accounts.id having sum(d.amount)<0
        )
        select p.id,p.amount,t.total from (select count(*)::int total from negative) t
        left join (select * from negative order by created_at desc,id limit ${query.pageSize} offset ${offset}) p on true`);
      const amounts = new Map(rows.flatMap(r => r.id ? [[r.id,r.amount] as const] : []));
      const items = amounts.size ? await page([...amounts.keys()]) : [];
      return {items, amounts, total:rows[0].total};
    }
    const [items, [totals]] = await Promise.all([
      page(),
      getDb().select({ total: count() }).from(accounts).innerJoin(owner, eq(owner.id, accounts.ownerUserId))
        .leftJoin(accountManagerAssignments, eq(accountManagerAssignments.accountId, accounts.id)).where(where),
    ]);
    return {items, amounts: await balances(items.map(item=>item.id)), total:totals.total};
  }
  const {items,amounts,total}=await load();
  return { items: items.map(item => ({ ...item, balance:amounts.get(item.id) ?? "0", manager: item.manager?.userId ? item.manager : null, status: item.active ? "ACTIVE" : "SUSPENDED" })),
    total, page: query.page, pageSize: query.pageSize };
}
export async function customerDetail(id: string) {
  const [customer] = await customerRows().where(and(eq(accounts.id, id), eq(owner.systemRole, "USER")));
  if (!customer) throw new AppError(404, "CUSTOMER_NOT_FOUND", "고객사를 찾을 수 없습니다.");
  const db = getDb();
  const [company, contact, addresses, members, recentTransactions, recentPurchaseOrders, summary, events] = await Promise.all([
    db.select({ nameEn: accounts.nameEn, ceoName: accounts.ceoName, businessType: accounts.businessType,
      address: accounts.address, businessNo: accounts.businessNumber, businessNumberLast4: accounts.businessNumberLast4 }).from(accounts).where(eq(accounts.id, id)),
    db.select().from(accountContacts).where(eq(accountContacts.accountId, id)),
    db.select().from(accountAddresses).where(eq(accountAddresses.accountId, id)).orderBy(desc(accountAddresses.isDefault), asc(accountAddresses.id)),
    db.select({ id: accountMembers.id, userId: users.id, name: users.name, email: users.email,
      type: accountMembers.type, role: accountMembers.role, status: accountMembers.status, authMethod: accountMembers.authMethod })
      .from(accountMembers).innerJoin(users, eq(users.id, accountMembers.userId)).where(eq(accountMembers.accountId, id)).orderBy(asc(accountMembers.createdAt), asc(accountMembers.id)),
    db.select({ id: depositTransactions.id, amount: depositTransactions.amount, description: depositTransactions.description,
      occurredOn: depositTransactions.occurredOn, orderCode: depositTransactions.orderCode })
      .from(depositTransactions).where(eq(depositTransactions.accountId, id)).orderBy(desc(depositTransactions.occurredOn), desc(depositTransactions.createdAt)).limit(10),
    db.select({ id: purchaseOrders.id, orderCode: purchaseOrders.orderCode, total: purchaseOrders.total,
      status: purchaseOrders.status, createdAt: purchaseOrders.createdAt }).from(purchaseOrders)
      .where(eq(purchaseOrders.accountId, id)).orderBy(desc(purchaseOrders.createdAt)).limit(10),
    db.select({ orderCount: count(), totalAmount: sql<string>`coalesce(sum(${purchaseOrders.total}), 0)::text` })
      .from(purchaseOrders).where(eq(purchaseOrders.accountId, id)),
    db.select().from(accountManagementEvents).where(eq(accountManagementEvents.accountId, id)).orderBy(desc(accountManagementEvents.createdAt)).limit(20),
  ]);
  return { ...customer, balance: (await balances([id])).get(id) ?? "0", manager: customer.manager?.userId ? customer.manager : null, status: customer.active ? "ACTIVE" : "SUSPENDED", company: { ...company[0], certificate: await certificateInfo(id), businessNo: displayBusinessNumber(company[0].businessNo, company[0].businessNumberLast4) }, contact: contact[0] ?? null,
    addresses, members, recentTransactions, recentPurchaseOrders, purchaseSummary: summary[0], recentManagementEvents: events };
}
export async function listManagers(query: Pick<CustomerQuery, "q" | "page" | "pageSize">) {
  const where = and(eq(users.status, "ACTIVE"), or(eq(users.systemRole, "SUPER_ADMIN"), eq(users.systemRole, "BEN_ADMIN")),
    sql`exists (select 1 from account_members m join accounts a on a.id=m.account_id where m.user_id=${users.id} and m.status='ACTIVE' and a.active=true)`,
    query.q ? or(ilike(users.name, search(query.q)), ilike(users.email, search(query.q))) : undefined);
  const [items, totals] = await Promise.all([
    getDb().select({ userId: users.id, name: users.name, email: users.email, title: benStaffProfiles.title })
      .from(users).leftJoin(benStaffProfiles, eq(benStaffProfiles.userId, users.id)).where(where)
      .orderBy(asc(users.name), asc(users.id)).limit(query.pageSize).offset((query.page - 1) * query.pageSize),
    getDb().select({ total: count() }).from(users).where(where),
  ]);
  return { items, total: totals[0].total, page: query.page, pageSize: query.pageSize };
}
