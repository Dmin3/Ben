import type { NextRequest } from "next/server";
import { endpoint, uuid, body } from "@/lib/operations/core";
import { reply } from "@/lib/orders/workflow";
import { customer, change } from "@/lib/orders/service";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return endpoint(async () => {
    const actor = await customer(req);
    const id = uuid((await params).id);
    return change(actor, id, await body(req, reply));
  });
}
