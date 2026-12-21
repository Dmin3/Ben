import { sql } from "drizzle-orm";
import type { Tx } from "@/lib/operations/core";

// One sequence for all kinds. Never truncate the suffix or reuse a number on rollback.
export async function nextOrderCode(tx: Tx) {
  const [row] = await tx.execute<{ year: string; serial: string }>(sql`
    select to_char(now() at time zone 'Asia/Seoul','YYYY') as year,
           nextval('public.order_code_seq')::text as serial
  `);
  return `BEN-${row.year}-${row.serial.padStart(4, "0")}`;
}
