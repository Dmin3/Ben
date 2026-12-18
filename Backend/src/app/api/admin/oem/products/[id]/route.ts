import type { NextRequest } from "next/server";
import { endpoint, operator, uuid, body } from "@/lib/operations/core";
import { getOem, saveOem, oemPatch } from "@/lib/orders/oem";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return endpoint(async () => {
    await operator(req);
    const id = uuid((await params).id);
    return getOem(id);
  });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return endpoint(async () => {
    const actor = await operator(req);
    const id = uuid((await params).id);
    return saveOem(actor, await body(req, oemPatch), id);
  });
}
