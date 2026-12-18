import type { NextRequest } from "next/server";
import { endpoint, uuid } from "@/lib/operations/core";
import { customer } from "@/lib/orders/service";
import { upload } from "@/lib/orders/files";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return endpoint(async () => {
    const actor = await customer(req);
    const id = uuid((await params).id);
    return upload(req, id, actor.accountId);
  });
}
