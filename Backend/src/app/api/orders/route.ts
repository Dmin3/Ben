import type { NextRequest } from "next/server";
import { endpoint, body, query } from "@/lib/operations/core";
import { filters, intake } from "@/lib/orders/workflow";
import { customer, list } from "@/lib/orders/service";
import { create } from "@/lib/orders/intake";

export async function GET(req: NextRequest) {
  return endpoint(async () => {
    const actor = await customer(req);

    return list(filters.parse({ ...query(req), status: req.nextUrl.searchParams.getAll("status").join(",") || undefined }), actor.accountId);
  });
}

export async function POST(req: NextRequest) {
  return endpoint(async () => {
    const actor = await customer(req);

    return create(actor, await body(req, intake));
  });
}
