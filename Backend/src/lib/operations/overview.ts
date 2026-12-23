import { and, count, desc, eq, ilike, inArray, sql, getTableColumns } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db/client";
import { adminHome,customerHome } from "./dashboard";
import { customerEvents,orderAlerts } from "./order-alerts";
import { searchCommerce } from "./order-search";
import { orderEvents,workOrders,activities, accounts, accountFactories, factories, users, accountMembers, membershipRequests, depositTransactions, depositAlerts, depositRequests, notificationReads } from "@/db/schema";
import type { AuthContext } from "@/lib/auth/types";
import { AppError } from "@/lib/http";
import { listNotices } from "./notices";
import { like, offset, paging } from "./core";
const activityCursor = z.string().max(80).refine(value => {
    const parts = value.split("|");
    return parts.length === 2 && z.iso.datetime().safeParse(parts[0]).success && z.uuid().safeParse(parts[1]).success;
});
export const activityQuery = paging.extend({ cursor: activityCursor.optional(), area: z.enum(["FACTORY", "NOTICE", "STAFF", "FINANCE", "AUTH", "DEPOSIT", "CUSTOMER", "ORDER", "OEM"]).optional(), actorUserId: z.uuid().optional(), resourceId: z.uuid().optional(), from: z.iso.datetime({ offset: true }).optional(), to: z.iso.datetime({ offset: true }).optional() });
export async function activityList(q: z.infer<typeof activityQuery>) {
    const where = and(q.area ? eq(activities.area, q.area) : undefined, q.actorUserId ? eq(activities.actorUserId, q.actorUserId) : undefined, q.resourceId ? eq(activities.resourceId, q.resourceId) : undefined, q.from ? sql `${activities.createdAt}>=${q.from}` : undefined, q.to ? sql `${activities.createdAt}<=${q.to}` : undefined);
    const [time, id] = q.cursor?.split("|") ?? [];
    // Keep all six fractional digits; converting to JS Date would skip rows in the same millisecond.
    const seek = time ? sql`(${activities.createdAt}, ${activities.id}) < (${time}::timestamptz, ${id}::uuid)` : undefined;
    const [rows, totals] = await Promise.all([
        getDb().select({ ...getTableColumns(activities),
            stamp: sql<string>`to_char(${activities.createdAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`,
        }).from(activities).where(and(where, seek)).orderBy(desc(activities.createdAt), desc(activities.id))
          .limit(q.pageSize + 1).offset(q.cursor ? 0 : offset(q)),
        getDb().select({ total: count() }).from(activities).where(where),
    ]);
    const last = rows[q.pageSize - 1];
    const nextCursor = rows.length > q.pageSize ? last.stamp + "|" + last.id : null;
    const items = rows.slice(0, q.pageSize).map(({ stamp, ...item }) => { void stamp; return item; });
    return { items, total: totals[0].total, page: q.page, pageSize: q.pageSize, nextCursor };
}
export const depositQuery = paging.extend({ accountId: z.uuid().optional(), type: z.enum(["all", "in", "out"]).default("all"), from: z.iso.date().optional(), to: z.iso.date().optional() });
export async function globalDeposits(q: z.infer<typeof depositQuery>, exporting=false) {
    const where = and(q.accountId ? eq(depositTransactions.accountId, q.accountId) : undefined, q.type === "all" ? undefined : q.type === "in" ? sql `${depositTransactions.amount}>0` : sql `${depositTransactions.amount}<0`, q.from ? sql `${depositTransactions.occurredOn}>=${q.from}` : undefined, q.to ? sql `${depositTransactions.occurredOn}<=${q.to}` : undefined, q.q ? ilike(depositTransactions.description, like(q.q)) : undefined);
    const [items, total] = await Promise.all([getDb().select({ id: depositTransactions.id, accountId: depositTransactions.accountId, customerName: accounts.name, amount: depositTransactions.amount, description: depositTransactions.description, descriptionCode: sql<string|null>`case when ${depositTransactions.description}='사입 상품 주문' and exists (select 1 from purchase_orders p where p.order_code=${depositTransactions.orderCode} and p.account_id=${depositTransactions.accountId}) then 'PURCHASE_ORDER' end`, occurredOn: depositTransactions.occurredOn, createdBy: depositTransactions.createdBy, createdAt: depositTransactions.createdAt, reversalOf: depositTransactions.reversalOf, orderCode: depositTransactions.orderCode }).from(depositTransactions).innerJoin(accounts, eq(accounts.id, depositTransactions.accountId)).where(where).orderBy(desc(depositTransactions.createdAt), desc(depositTransactions.id)).limit(exporting?-1:q.pageSize).offset(exporting?0:offset(q)), getDb().select({ total: count() }).from(depositTransactions).where(where)]);
    return { items, total: total[0].total, page: q.page, pageSize: q.pageSize, approvalRequired: true };
}
export async function depositSummary() {
    const [r] = await getDb().select({ balance: sql<string> `coalesce(sum(amount),0)::text`, monthIn: sql<string> `coalesce(sum(amount) filter(where amount>0 and to_char(occurred_on,'YYYY-MM')=to_char(now() at time zone 'Asia/Seoul','YYYY-MM')),0)::text`, monthUsed: sql<string> `coalesce(sum(-amount) filter(where amount<0 and to_char(occurred_on,'YYYY-MM')=to_char(now() at time zone 'Asia/Seoul','YYYY-MM')),0)::text` }).from(depositTransactions);
    const [pending] = await getDb().select({ count: count(), amount: sql<string> `coalesce(sum(${depositRequests.amount}),0)::text` }).from(depositRequests).where(eq(depositRequests.status, "PENDING"));
    return { ...r, pending, currency: "CNY", approvalRequired: true, allowNegativeBalance: true };
}
export async function dashboard(actor: AuthContext, admin: boolean) {
    const db = getDb();
    if (admin) {
        const [customerCount, factoryCount, pending, totals] = await Promise.all([db.select({ total: count() }).from(accounts).innerJoin(users, eq(users.id, accounts.ownerUserId)).where(eq(users.systemRole, "USER")), db.select({ total: count() }).from(factories).where(eq(factories.status, "ACTIVE")), db.select({ total: count() }).from(membershipRequests).where(eq(membershipRequests.status, "PENDING")), depositSummary()]);
        return { customerCount: customerCount[0].total, activeFactories: factoryCount[0].total, pendingMembershipRequests: pending[0].total, deposit: totals, ...await adminHome(), unavailable: ["shippingSettlement"] };
    }
    const [members, fs, deposit, ns] = await Promise.all([db.select({ total: count() }).from(accountMembers).where(and(eq(accountMembers.accountId, actor.accountId), eq(accountMembers.status, "ACTIVE"))), db.select({ total: count() }).from(accountFactories).innerJoin(factories, eq(factories.id, accountFactories.factoryId)).where(and(eq(accountFactories.accountId, actor.accountId), eq(accountFactories.status, "ACTIVE"), eq(factories.status, "ACTIVE"))), db.select({ balance: sql<string> `coalesce(sum(amount),0)::text` }).from(depositTransactions).where(eq(depositTransactions.accountId, actor.accountId)), listNotices({ page: 1, pageSize: 5, q: "" }, actor)]);
    return { memberCount: members[0].total, factoryCount: fs[0].total, balance: deposit[0].balance, currency: "CNY", notices: ns.items, ...await customerHome(actor.accountId,deposit[0].balance), unavailable: [] };
}
export async function search(actor: AuthContext, q: string, admin: boolean) {
    const db = getDb();
    const ns = await listNotices({ page: 1, pageSize: 10, q }, admin ? undefined : actor);
    const fs = admin ? await db.select({ id: factories.id, name: factories.name }).from(factories).where(ilike(factories.name, like(q))).limit(10) : await db.select({ id: factories.id, name: factories.name }).from(factories).innerJoin(accountFactories, eq(accountFactories.factoryId, factories.id)).where(and(eq(accountFactories.accountId, actor.accountId), eq(accountFactories.status, "ACTIVE"), eq(factories.status, "ACTIVE"), ilike(factories.name, like(q)))).limit(10);
    const customers = admin ? await db.select({ id: accounts.id, name: accounts.name }).from(accounts).innerJoin(users, eq(users.id, accounts.ownerUserId)).where(and(eq(users.systemRole, "USER"), ilike(accounts.name, like(q)))).limit(10) : [];
    return { notices: ns.items, factories: fs, customers, limitPerType: 10, unavailable: [], ...await searchCommerce(q,admin?undefined:actor.accountId) };
}
export async function notifications(actor: AuthContext, q: z.infer<typeof paging>) {
    const notices = await listNotices(q, actor);
    const alerts = await getDb().select().from(depositAlerts).where(eq(depositAlerts.accountId, actor.accountId)).orderBy(desc(depositAlerts.createdAt)).limit(q.pageSize).offset(offset(q));
    const orders = await orderAlerts(actor.accountId,q.pageSize,offset(q));
    const ids = [...orders, ...notices.items, ...alerts].map(row => row.id);
    const reads = ids.length ? await getDb().select({ source: notificationReads.source, sourceId: notificationReads.sourceId })
        .from(notificationReads).where(and(eq(notificationReads.userId, actor.userId), inArray(notificationReads.sourceId, ids))) : [];
    const seen = new Set(reads.map(x => `${x.source}:${x.sourceId}`));
    return { orders:orders.map(x=>({...x,source:"ORDER",read:seen.has("ORDER:"+x.id)})),notices: notices.items.map(x => ({ ...x, source: "NOTICE", read: seen.has(`NOTICE:${x.id}`) })), alerts: alerts.map(x => ({ ...x, source: "DEPOSIT", read: seen.has(`DEPOSIT:${x.id}`) })), page: q.page, pageSize: q.pageSize };
}
export async function markNotification(actor: AuthContext, source: "NOTICE" | "DEPOSIT" | "ORDER", id: string) {
    if(source==="ORDER"){
        const [row]=await getDb().select({id:orderEvents.id}).from(orderEvents)
          .innerJoin(workOrders,eq(workOrders.id,orderEvents.orderId))
          .where(and(customerEvents(actor.accountId),eq(orderEvents.id,id)));
        if(!row) throw new AppError(404,"NOTIFICATION_NOT_FOUND","알림이 없습니다.");
    } else if (source === "NOTICE") {
        const { getNotice } = await import("./notices");
        await getNotice(id, actor);
    }
    else {
        const [r] = await getDb().select({ id: depositAlerts.id }).from(depositAlerts).where(and(eq(depositAlerts.id, id), eq(depositAlerts.accountId, actor.accountId)));
        if (!r)
            throw new AppError(404, "NOTIFICATION_NOT_FOUND", "알림이 없습니다.");
    }
    await getDb().insert(notificationReads).values({ userId: actor.userId, source, sourceId: id }).onConflictDoNothing();
    return { read: true };
}
