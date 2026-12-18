import type { NextRequest } from "next/server";
import { endpoint, operator, uuid, body } from "@/lib/operations/core";
import { command } from "@/lib/orders/workflow";
import { change } from "@/lib/orders/service";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return endpoint(async () => {
    const actor = await operator(req);
    const id = uuid((await params).id);
    return change(actor, id, await body(req, command));
  });
}
