import type { NextRequest } from "next/server";
import { endpoint, uuid } from "@/lib/operations/core";
import { customer } from "@/lib/orders/service";
import { download } from "@/lib/orders/submissions";
export function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string; fileId: string }> },
) {
  return endpoint(async () => {
    const actor = await customer(req);
    const { id, fileId } = await ctx.params;
    return download(uuid(id), uuid(fileId), actor.accountId);
  });
}
