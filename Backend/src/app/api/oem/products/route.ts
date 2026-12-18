import type { NextRequest } from "next/server";
import { endpoint, query } from "@/lib/operations/core";
import { customer } from "@/lib/orders/service";
import { listOem, oemFilters } from "@/lib/orders/oem";

export async function GET(req: NextRequest) {
  return endpoint(async () => {
    const actor = await customer(req);

    return listOem(oemFilters.parse(query(req)), actor.accountId);
  });
}
