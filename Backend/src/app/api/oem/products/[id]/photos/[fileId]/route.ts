import type { NextRequest } from "next/server";
import { endpoint, uuid } from "@/lib/operations/core";
import { customer } from "@/lib/orders/service";
import { readPhoto } from "@/lib/orders/oem";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; fileId: string }> }) {
  return endpoint(async () => {
    const actor = await customer(req);
    const id = uuid((await params).id);
    return readPhoto(id, uuid((await params).fileId), actor.accountId, req.nextUrl.searchParams.get("size") === "thumb" ? req : undefined);
  });
}
