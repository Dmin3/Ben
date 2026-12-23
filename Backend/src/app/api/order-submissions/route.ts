import type { NextRequest } from "next/server";
import { endpoint, query } from "@/lib/operations/core";
import { customer } from "@/lib/orders/service";
import { filters, list, submit } from "@/lib/orders/submissions";
export function GET(req: NextRequest) {
  return endpoint(async () => {
    const actor = await customer(req);
    return list(filters.parse(query(req)), actor.accountId);
  });
}
export function POST(req: NextRequest) {
  return endpoint(async () => submit(req, await customer(req)), 201);
}
