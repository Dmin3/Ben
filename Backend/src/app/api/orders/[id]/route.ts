import type { NextRequest } from "next/server";
import { endpoint, uuid } from "@/lib/operations/core";
import { customer, detail } from "@/lib/orders/service";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return endpoint(async () => {
    const actor = await customer(req);
    const id = uuid((await params).id);
    return detail(id, actor.accountId);
  });
}
