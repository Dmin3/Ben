import type { NextRequest } from "next/server";
import { endpoint, operator, body, query } from "@/lib/operations/core";
import { listOem, oemFilters, saveOem, oemInput } from "@/lib/orders/oem";

export async function GET(req: NextRequest) {
  return endpoint(async () => {
    await operator(req);

    return listOem(oemFilters.parse(query(req)));
  });
}

export async function POST(req: NextRequest) {
  return endpoint(async () => {
    const actor = await operator(req);

    return saveOem(actor, await body(req, oemInput));
  });
}
