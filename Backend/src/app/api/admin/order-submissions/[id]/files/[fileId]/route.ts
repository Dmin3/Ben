import type { NextRequest } from "next/server";
import { endpoint, operator, uuid } from "@/lib/operations/core";

import { download } from "@/lib/orders/submissions";
export function GET(
  req: NextRequest,
  ctx: { params: Promise<{ id: string; fileId: string }> },
) {
  return endpoint(async () => {
    await operator(req);
    const { id, fileId } = await ctx.params;
    return download(uuid(id), uuid(fileId));
  });
}
