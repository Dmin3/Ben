import type { NextRequest } from "next/server";
import { endpoint, uuid } from "@/lib/operations/core";
import { customer } from "@/lib/orders/service";
import { download } from "@/lib/orders/files";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; fileId: string }> }) {
  return endpoint(async () => {
    const actor = await customer(req);
    const id = uuid((await params).id);
    return download(id, uuid((await params).fileId), actor.accountId);
  });
}
