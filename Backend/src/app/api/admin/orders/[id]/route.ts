import type { NextRequest } from "next/server";
import { endpoint, operator, uuid } from "@/lib/operations/core";
import { detail } from "@/lib/orders/service";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return endpoint(async () => {
    await operator(req);
    const id = uuid((await params).id);
    return detail(id);
  });
}
