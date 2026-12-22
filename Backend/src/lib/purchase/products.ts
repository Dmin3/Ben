import { createHash } from "node:crypto";
import { isNull, and, asc, count, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { getDb } from "@/db/client";
import { additionalRecipients as recipients, accounts, purchaseImportFiles, purchaseProducts as products, purchaseVariants as variants, purchaseImages as images } from "@/db/schema";
import { AppError } from "@/lib/http";
import type { ListQuery, ProductInput, ProductPatch } from "./schemas";

type Tx = Parameters<Parameters<ReturnType<typeof getDb>["transaction"]>[0]>[0];
export async function lockProduct(tx: Tx, id: string) {
  const [product] = await tx.select().from(products).where(eq(products.id, id)).for("update");
  if (!product) throw new AppError(404, "PRODUCT_NOT_FOUND", "상품이 없습니다.");
  return product;
}

export function audience(accountId?:string){
  return accountId ? or(isNull(products.accountId), eq(products.accountId, accountId),
    inArray(products.id, getDb().select({id: recipients.productId}).from(recipients)
      .where(eq(recipients.accountId, accountId)))) : isNull(products.accountId);
}

async function targets(tx: Tx, input: ProductInput | ProductPatch) {
  const { accountId, accountIds, visibility } = input;
  if (accountIds && !accountIds.length) throw new AppError(400,"INVALID_AUDIENCE","공개 고객사를 선택하세요.");
  if (!visibility && !accountIds) return accountId === undefined ? undefined : accountId ? [accountId] : [];
  if (accountId !== undefined || (visibility === "ALL" ? !!accountIds : !accountIds?.length))
    throw new AppError(400, "INVALID_AUDIENCE", "공개 대상 설정을 확인해 주세요.");
  const ids = [...new Set(accountIds)];
  if (ids.length) {
    const found = await tx.select({id:accounts.id}).from(accounts).where(inArray(accounts.id,ids));
    if (found.length !== ids.length) throw new AppError(400,"INVALID_AUDIENCE","고객사를 확인해 주세요.");
  }
  return ids;
}
async function saveTargets(tx: Tx, productId: string, ids: string[]) {
  await tx.delete(recipients).where(eq(recipients.productId,productId));
  if (ids.length > 1) await tx.insert(recipients).values(ids.slice(1).map(accountId=>({productId,accountId})));
}
async function checkProduct(tx:Tx,input:Partial<typeof products.$inferInsert>){
  if(input.accountId){
    const [account]=await tx.select({id:accounts.id}).from(accounts).where(eq(accounts.id,input.accountId));
    if(!account) throw new AppError(400,"INVALID_ACCOUNT","등록 화주를 확인해 주세요.");
  }
  if(input.saleUnit==="box" && !input.boxQuantity)
    throw new AppError(400,"BOX_QUANTITY_REQUIRED","박스 입수를 입력해 주세요.");
  if(input.source && input.source!=="market" ? !input.productUrl : !input.market || !input.shopNumber)
    throw new AppError(400,"INVALID_SOURCE","시장과 가게번호 또는 온라인 상품 링크가 필요합니다.");
}
async function replaceVariants(tx: Tx, id: string, sizes: string[], colors: ProductInput["colors"], groups:ProductInput["optionGroups"]=[]) {
  if (groups.reduce((n,g)=>n*g.values.length,sizes.length * colors.length) > 500) throw new AppError(400, "VARIANT_LIMIT", "상품 옵션 조합은 최대 500개입니다.");
  await tx.update(variants).set({ active: false }).where(eq(variants.productId, id));
  const combinations=groups.reduce<Record<string,string>[]>((all,g)=>
    all.flatMap(values=>g.values.map(value=>({...values,[g.name]:value}))),[{}]);
  const rows = combinations.flatMap(options=>{
    const optionKey=groups.length?createHash("sha256").update(JSON.stringify(Object.entries(options).sort(([a],[b])=>a<b?-1:1))).digest("hex"):"";
    return sizes.flatMap(size => colors.map(color => ({ productId:id, size, color:color.name, colorHex:color.hex??null, active:true,options,optionKey })));
  });
  // Preserve IDs used by carts and historical orders.
  await tx.insert(variants).values(rows).onConflictDoUpdate({
    target: [variants.productId, variants.color, variants.size, variants.optionKey], set: { active: true, colorHex: sql`excluded.color_hex` },
  });
}

export async function createProducts(actor: string, inputs: ProductInput[], archive?: { originalName: string; objectKey: string; sizeBytes: number }) {
  return getDb().transaction(async tx => {
    const result = [];
    for (const input of inputs) {
      const { sizes, colors, ...fields } = input;
      const ids = await targets(tx,input);
      delete fields.visibility;
      delete fields.accountIds;
      fields.accountId = ids?.[0] ?? null;
      await checkProduct(tx,fields);
      const [product] = await tx.insert(products).values({ ...fields,market:fields.market??fields.source??"market",shopNumber:fields.shopNumber??"",createdBy: actor }).returning();
      await replaceVariants(tx, product.id, sizes, colors,fields.optionGroups);
      if (ids?.length) await saveTargets(tx,product.id,ids);
      result.push(product);
    }
    if (archive) await tx.insert(purchaseImportFiles).values({
      ...archive, createdBy: actor, productIds: result.map(p => p.id),
    });
    return result;
  });
}

export async function updateProduct(id: string, input: ProductPatch) {
  await getDb().transaction(async tx => {
    const current=await lockProduct(tx, id);
    const { sizes, colors, imageIds, ...fields } = input;
    const ids = await targets(tx,input);
    delete fields.visibility;
    delete fields.accountIds;
    if (ids) {
      fields.accountId = ids[0] ?? null;
      await saveTargets(tx,id,ids);
    }
    await checkProduct(tx,{...current,...fields});
    await tx.update(products).set({ ...fields, updatedAt: new Date() }).where(eq(products.id, id));
    if (sizes || colors || fields.optionGroups) {
      const old = await tx.select().from(variants).where(and(eq(variants.productId, id), eq(variants.active, true)));
      const nextSizes = sizes ?? [...new Set(old.map(v => v.size))];
      const nextColors = colors ?? [...new Map(old.map(v => [v.color, { name: v.color, hex: v.colorHex }])).values()];
      await replaceVariants(tx, id, nextSizes, nextColors,fields.optionGroups??current.optionGroups);
    }
    if (imageIds) {
      const existing = await tx.select({ id: images.id }).from(images).where(eq(images.productId, id));
      if (existing.length !== imageIds.length || existing.some(i => !imageIds.includes(i.id)))
        throw new AppError(400, "INVALID_IMAGE_ORDER", "현재 상품의 모든 사진을 순서대로 지정해 주세요.");
      for (const [position, imageId] of imageIds.entries())
        await tx.update(images).set({ position }).where(eq(images.id, imageId));
    }
  });
  return productDetail(id, true);
}

async function decorate(rows: (typeof products.$inferSelect)[],admin:boolean) {
  if (!rows.length) return [];
  const ids = rows.map(p => p.id);
  const [extra, options, photos] = await Promise.all([
    admin ? getDb().select().from(recipients).where(inArray(recipients.productId,ids)) : [],
    getDb().select().from(variants).where(and(inArray(variants.productId, ids), eq(variants.active, true))).orderBy(asc(variants.color), asc(variants.size)),
    getDb().select({ id: images.id, productId: images.productId, position: images.position }).from(images)
      .where(inArray(images.productId, ids)).orderBy(asc(images.position), asc(images.id)),
  ]);
  return rows.map(p => ({ ...p,
    accountId: admin ? p.accountId : undefined,
    visibility: admin ? (p.accountId ? "SELECTED" : "ALL") : undefined,
    accountIds: admin ? (p.accountId ? [p.accountId,...extra.filter(e=>e.productId===p.id).map(e=>e.accountId)] : []) : undefined,
    shopMemo:admin?p.shopMemo:undefined, currency: "CNY", variants: options.filter(v => v.productId === p.id),
    images: photos.filter(i => i.productId === p.id).map(i => ({ ...i, url: `/api/purchase/images/${i.id}`, thumbnailUrl: `/api/purchase/images/${i.id}?size=thumb` })) }));
}

export async function productDetail(id: string, admin = false,accountId?:string) {
  const rows = await getDb().select().from(products).where(and(eq(products.id, id), admin ? undefined : and(eq(products.active,true),audience(accountId))));
  if (!rows.length) throw new AppError(404, "PRODUCT_NOT_FOUND", "상품이 없습니다.");
  return (await decorate(rows,admin))[0];
}

export async function listProducts(query: ListQuery, admin = false,accountId?:string) {
  const pattern = `%${query.q.replace(/[\\%_]/g, "\\$&")}%`;
  const price = query.sort === "priceLow" ? asc(products.unitPrice)
    : query.sort === "priceHigh" ? desc(products.unitPrice) : undefined;
  const filter = and(query.newOnly === "true" ? sql`${products.createdAt} >= now() - interval '7 days'` : undefined,
    admin ? undefined : and(eq(products.active,true),audience(accountId)), query.market ? eq(products.market, query.market) : undefined,
    or(ilike(products.productName,pattern),ilike(products.productNumber, pattern), ilike(products.market, pattern), ilike(products.shopNumber, pattern)));
  const [rows, totals] = await Promise.all([
    getDb().select().from(products).where(filter).orderBy(...(price ? [price] : []), desc(products.createdAt), desc(products.id)).limit(query.pageSize).offset((query.page - 1) * query.pageSize),
    getDb().select({ total: count() }).from(products).where(filter),
  ]);
  return { items: await decorate(rows,admin), total: totals[0].total, page: query.page, pageSize: query.pageSize };
}
