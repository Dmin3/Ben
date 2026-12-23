import type { NextRequest } from "next/server";
import { endpoint, operator, uuid } from "@/lib/operations/core";
import { complete } from "@/lib/orders/submissions";
export function POST(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
) {
  return endpoint(async () => {
    const actor = await operator(req);
    return complete(uuid((await ctx.params).id), actor);
  });
}
