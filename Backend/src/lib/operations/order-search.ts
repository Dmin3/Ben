import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { payloads } from "@/lib/orders/details";
import { getDb } from "@/db/client";
import {
  workOrders as orders,
  oemProducts as oem,
  purchaseProducts as products,
  accounts,
} from "@/db/schema";
import { audience } from "@/lib/purchase/products";
import { like } from "./core";

export async function searchCommerce(q: string, customerId?: string) {
  const db = getDb(),
    pattern = like(q);
  const [matches, oemProducts, purchaseProducts] = await Promise.all([
    db
      .select({
        id: orders.id,
        orderCode: orders.orderCode,
        kind: orders.kind,
        productName: orders.productName,
        stage: orders.stage,
        status: orders.status,
        customerName: accounts.name,
      })
      .from(orders)
      .innerJoin(payloads, eq(payloads.orderId, orders.id))
      .innerJoin(accounts, eq(accounts.id, orders.accountId))
      .where(
        and(
          customerId ? eq(orders.accountId, customerId) : undefined,
          or(
            ilike(orders.orderCode, pattern),
            ilike(orders.productName, pattern),
            ilike(accounts.name, pattern),
            ilike(payloads.internalCode, pattern),
            sql`exists(select 1 from purchase_order_items i where i.order_id=${orders.purchaseId}
          and (i.snapshot->>'productNumber' ilike ${pattern} or i.snapshot->>'productName' ilike ${pattern}))`,
          ),
        ),
      )
      .orderBy(desc(orders.createdAt), desc(orders.id))
      .limit(10),
    db
      .select({ id: oem.id, name: oem.name, category: oem.category, accountId: oem.accountId })
      .from(oem)
      .where(
        and(
          customerId ? and(eq(oem.visible, true), eq(oem.accountId, customerId)) : undefined,
          or(ilike(oem.name, pattern), ilike(oem.category, pattern)),
        ),
      )
      .orderBy(desc(oem.createdAt), desc(oem.id))
      .limit(10),
    db
      .select({
        id: products.id,
        productName: products.productName,
        productNumber: products.productNumber,
        market: products.market,
        soldOut: products.soldOut,
      })
      .from(products)
      .where(
        and(
          customerId ? and(eq(products.active, true), audience(customerId)) : undefined,
          or(
            ilike(products.productName, pattern),
            ilike(products.productNumber, pattern),
            ilike(products.category, pattern),
            ilike(products.market, pattern),
            ilike(products.shopNumber, pattern),
          ),
        ),
      )
      .orderBy(desc(products.createdAt), desc(products.id))
      .limit(10),
  ]);
  return { orders: matches, oemProducts, purchaseProducts };
}
