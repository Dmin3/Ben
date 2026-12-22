import { thumbnail } from "@/lib/storage/thumbnails";
import { and, asc, count, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { factoryLookup, matchingFactory } from "./summary";
import { getDb } from "@/db/client";
import {
  accounts,
  factories,
  oemPhotos as photos,
  oemProducts as products,
  workOrders as orders,
} from "@/db/schema";
import type { AuthContext } from "@/lib/auth/types";
import { AppError } from "@/lib/http";
import { audit } from "@/lib/operations/audit";
import { like, lockOperator, offset, paging } from "@/lib/operations/core";
import { parseFile, privateDownload } from "@/lib/operations/files";
import { money } from "@/lib/purchase/schemas";
import { cleanupObject, storeObject } from "@/lib/storage/objects";

const label = z.string().trim().min(1).max(160);
export const oemInput = z.strictObject({
  accountId: z.uuid(),
  name: label,
  category: label,
  factoryId: z.uuid().nullable().optional(),
  unitPrice: money.nullable().optional(),
  moq: z.number().int().positive().max(1e7).nullable().optional(),
  moqUnit: z.enum(["pcs", "ea"]).optional(),
  avgLeadDays: z.number().int().positive().max(3650).nullable().optional(),
  quality: z.enum(["A", "B", "C"]).nullable().optional(),
  qualityMemo: z.string().max(2000).nullable().optional(),
  visible: z.boolean().optional(),
});
export const oemPatch = oemInput
  .omit({ accountId: true })
  .partial()
  .refine((v) => Object.keys(v).length > 0);
export const oemFilters = paging.extend({
  accountId: z.uuid().optional(), category: label.optional(), factoryId: z.uuid().optional(),
  origin: z.enum(["manual", "first"]).optional(),
  sort: z.enum(["customer", "created", "recent", "runs", "priceLow", "priceHigh"]).optional(),
});
const missing = () => new AppError(404, "OEM_NOT_FOUND", "제작상품을 찾을 수 없습니다.");
const scope = (id: string, customer?: string) =>
  and(
    eq(products.id, id),
    customer ? and(eq(products.visible, true), eq(products.accountId, customer)) : undefined,
  );

async function decorate(rows: (typeof products.$inferSelect)[], customer?: string) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const db = getDb();
  const [factory, images, history] = await Promise.all([
    factoryLookup(db, rows, customer),
    db
      .select({ id: photos.id, productId: photos.productId, name: photos.name })
      .from(photos)
      .where(inArray(photos.productId, ids))
      .orderBy(asc(photos.createdAt)),
    db
      .select({
        id: orders.id,
        orderCode: orders.orderCode,
        stage: orders.stage,
        status: orders.status,
        createdAt: orders.createdAt,
        updatedAt: orders.updatedAt,
        productId: orders.oemProductId,
      })
      .from(orders)
      .where(and(inArray(orders.oemProductId, ids), customer ? eq(orders.accountId, customer) : undefined))
      .orderBy(desc(orders.createdAt)),
  ]);
  return rows.map((row) => {
    const linked = history.filter((h) => h.productId === row.id);
    const completed = linked
      .filter((h) => h.status === "completed")
      .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
    return {
      ...row,
      qualityMemo: customer ? undefined : row.qualityMemo,
      quality: customer ? undefined : row.quality,
      ...factory(row.factoryId),
      images: images.filter((i) => i.productId === row.id).map(i=>({...i,
        thumbnailUrl: `/api/${customer ? "" : "admin/"}oem/products/${row.id}/photos/${i.id}?size=thumb`})) ,
      history: linked,
      runs: completed.length,
      lastMadeAt: completed[0]?.updatedAt ?? null,
    };
  });
}
export async function getOem(id: string, customer?: string) {
  const rows = await getDb().select().from(products).where(scope(id, customer));
  if (!rows.length) throw missing();
  return (await decorate(rows, customer))[0];
}
export async function listOem(q: z.output<typeof oemFilters>, customer?: string) {
  const accountId = customer ?? q.accountId;
  const linked = sql`w.oem_product_id = ${products.id} and w.account_id = ${products.accountId}`;
  const completed = sql`from ${orders} w where ${linked} and w.status = 'completed'`;
  const sorts = {
    created: [],
    customer: customer ? [] : [asc(accounts.name), asc(accounts.id)],
    recent: [sql`coalesce((select max(w.updated_at) ${completed}), ${products.createdAt}) desc`],
    runs: [sql`(select count(*) ${completed}) desc`],
    priceLow: [sql`${products.unitPrice} asc nulls last`],
    priceHigh: [sql`${products.unitPrice} desc nulls last`],
  };
  const base = and(
    customer ? eq(products.visible, true) : undefined,
    accountId ? eq(products.accountId, accountId) : undefined,
    q.factoryId ? and(eq(products.factoryId, q.factoryId), customer ? matchingFactory(products.factoryId, customer) : undefined) : undefined,
    q.origin ? eq(products.origin, q.origin) : undefined,
    q.q ? or(
      ilike(products.name, like(q.q)),
      matchingFactory(products.factoryId, customer, like(q.q)),
      sql`exists (select 1 from ${orders} w where ${linked} and w.order_code ilike ${like(q.q)})`,
    ) : undefined,
  );
  const db = getDb();
  const where = and(base, q.category ? eq(products.category, q.category) : undefined);
  const [page, categories] = await Promise.all([
    db.select({ product: products }).from(products).innerJoin(accounts, eq(accounts.id, products.accountId))
      .where(where).orderBy(...sorts[q.sort ?? "created"], desc(products.createdAt), desc(products.id))
      .limit(q.pageSize).offset(offset(q)),
    db.select({ category: products.category, n: count() }).from(products).where(base).groupBy(products.category),
  ]);
  const categoryCounts = Object.fromEntries(categories.map(c => [c.category, c.n]));
  const total = categories.reduce((sum,c) => sum + (!q.category || c.category === q.category ? c.n : 0), 0);
  return { items: await decorate(page.map(r=>r.product), customer), total, categoryCounts, page: q.page, pageSize: q.pageSize };
}
export async function saveOem(
  actor: AuthContext,
  input: z.output<typeof oemInput> | z.output<typeof oemPatch>,
  id?: string,
) {
  return getDb().transaction(async (tx) => {
    await lockOperator(tx, actor);
    if (input.factoryId) {
      const [f] = await tx
        .select({ id: factories.id })
        .from(factories)
        .where(and(eq(factories.id, input.factoryId), eq(factories.status, "ACTIVE")));
      if (!f) throw new AppError(400, "INVALID_FACTORY", "공장을 확인해 주세요.");
    }
    if ("accountId" in input) {
      const [a] = await tx.select({ id: accounts.id }).from(accounts).where(eq(accounts.id, input.accountId));
      if (!a) throw new AppError(400, "INVALID_ACCOUNT", "고객사를 확인해 주세요.");
    }
    const [row] =
      "accountId" in input
        ? await tx.insert(products).values(input).returning()
        : await tx
            .update(products)
            .set(input)
            .where(eq(products.id, z.uuid().parse(id)))
            .returning();
    if (!row) throw missing();
    await audit(tx, actor.userId, "OEM", id ? "UPDATE" : "CREATE", row.id, undefined, {}, row.accountId);
    return row;
  });
}
export async function uploadPhoto(req: Request, id: string, actor: AuthContext) {
  const { name, type, bytes } = await parseFile(req);
  if (!type.startsWith("image/")) throw new AppError(400, "IMAGE_REQUIRED", "이미지만 등록 가능합니다.");
  const objectKey = await storeObject("oem", bytes, type);
  try {
    return await getDb().transaction(async (tx) => {
      await lockOperator(tx, actor);
      const [p] = await tx.select().from(products).where(scope(id)).for("update");
      if (!p) throw missing();
      const [total] = await tx.select({ n: count() }).from(photos).where(eq(photos.productId, id));
      if (total.n >= 10) throw new AppError(409, "IMAGE_LIMIT", "최대 10장입니다.");
      const [row] = await tx
        .insert(photos)
        .values({ productId: id, objectKey, name, type })
        .returning({ id: photos.id, name: photos.name });
      return row;
    });
  } catch (error) {
    await cleanupObject(objectKey);
    throw error;
  }
}
export async function readPhoto(id: string, fileId: string, customer?: string, preview?: Request) {
  const [row] = await getDb()
    .select({ thumbnailKey: photos.thumbnailKey, name: photos.name, contentType: photos.type, objectKey: photos.objectKey })
    .from(photos)
    .innerJoin(products, eq(products.id, photos.productId))
    .where(and(scope(id, customer), eq(photos.id, fileId)));
  if (!row) throw missing();
  if (preview) return thumbnail(preview,"oem",fileId,{...row,contentBase64:null});
  return privateDownload(row);
}
export async function deletePhoto(id: string, fileId: string, actor: AuthContext) {
  const file = await getDb().transaction(async (tx) => {
    await lockOperator(tx, actor);
    const [row] = await tx
      .delete(photos)
      .where(and(eq(photos.productId, id), eq(photos.id, fileId)))
      .returning();
    if (!row) throw missing();
    return row;
  });
  await cleanupObject(file.objectKey);
  if (file.thumbnailKey) await cleanupObject(file.thumbnailKey);
  return { deleted: true };
}
