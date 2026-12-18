import type { NextRequest } from "next/server";
import { endpoint, uuid } from "@/lib/operations/core";
import { customer } from "@/lib/orders/service";
import { getOem } from "@/lib/orders/oem";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return endpoint(async () => {
    const actor = await customer(req);
    const id = uuid((await params).id);
    return getOem(id, actor.accountId);
  });
}
