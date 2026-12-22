import { z } from "zod";
const label = z.string().trim().min(1).max(100);
export const money = z.string().regex(/^(0|[1-9]\d{0,9})(\.\d{1,2})?$/);
const sizes = z.array(label).min(1).max(50).refine(v => new Set(v).size === v.length, "Duplicate sizes");
const colors = z.array(z.object({ name: label, hex: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullable().optional() }).strict())
  .min(1).max(50).refine(v => new Set(v.map(c => c.name)).size === v.length, "Duplicate colors");
const productShape = z.object({
  visibility: z.enum(["ALL","SELECTED"]).optional(),
  accountIds: z.array(z.uuid().transform(id=>id.toLowerCase())).min(1).optional(),
  accountId:z.uuid().nullable().optional(), category:label.nullable().optional(), productName:label.nullable().optional(),
  source:z.enum(["market","1688","taobao"]).optional(), productUrl:z.httpUrl().max(2000).nullable().optional(),
  saleUnit:label.optional(), boxQuantity:z.number().int().positive().max(1000000).nullable().optional(),
  soldOut:z.boolean().optional(), shopMemo:z.string().trim().max(2000).nullable().optional(),
  optionGroups:z.array(z.strictObject({name:label,values:z.array(label).min(1).max(50).refine(v=>new Set(v).size===v.length)}))
    .max(8).refine(g=>new Set(g.map(v=>v.name)).size===g.length).optional(),
  market: label.optional(), shopNumber: label.optional(), productNumber: label,
  unitPrice: money.refine(v => Number(v) > 0), sizes, colors,
  moq: z.number().int().min(1).max(100000).default(1),
  leadTime: z.string().trim().max(100).nullable().optional(),
  memo: z.string().trim().max(2000).nullable().optional(),
  active: z.boolean().default(true),
}).strict();
export const productInput=productShape.refine(v=>!v.source||v.source==="market"?!!v.market&&!!v.shopNumber:!!v.productUrl,"구매처 정보가 필요합니다.");
export const productPatch = productShape.partial().extend({
  imageIds: z.array(z.uuid()).max(10).refine(v => new Set(v).size === v.length).optional(),
}).strict().refine(v => Object.keys(v).length > 0);
export const listQuery = z.object({
  sort: z.enum(["recent", "priceLow", "priceHigh"]).optional(),
  newOnly: z.enum(["true", "false"]).optional(),
  q: z.string().trim().max(100).default(""), market: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export const cartInput = z.object({ variantId: z.uuid(), quantity: z.number().int().min(1).max(100000), note: z.string().trim().max(2000).default("") }).strict();
export const orderInput = z.object({
  requestKey: z.uuid(), cartItemIds: z.array(z.uuid()).min(1).max(500).refine(v => new Set(v).size === v.length),
  expectedTotal: money, shippingMethod: z.enum(["SEA", "AIR"]),
}).strict();
export type ProductInput = z.infer<typeof productInput>;
export type ProductPatch = z.infer<typeof productPatch>;
export type ListQuery = z.infer<typeof listQuery>;
export type CartInput = z.infer<typeof cartInput>;
export type OrderInput = z.infer<typeof orderInput>;
