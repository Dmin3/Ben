import { editOrder, orderPatch } from "@/lib/orders/edit";
import { body } from "@/lib/operations/core";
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

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return endpoint(async () => {
    const actor = await operator(req);
    return editOrder(actor, uuid((await params).id), await body(req,orderPatch), true);
  });
}
