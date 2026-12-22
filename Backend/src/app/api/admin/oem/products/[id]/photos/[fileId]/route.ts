import type { NextRequest } from "next/server";
import { endpoint, operator, uuid } from "@/lib/operations/core";
import { readPhoto, deletePhoto } from "@/lib/orders/oem";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; fileId: string }> }) {
  return endpoint(async () => {
    await operator(req);
    const id = uuid((await params).id);
    return readPhoto(id, uuid((await params).fileId), undefined, req.nextUrl.searchParams.get("size") === "thumb" ? req : undefined);
  });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; fileId: string }> },
) {
  return endpoint(async () => {
    const actor = await operator(req);
    const id = uuid((await params).id);
    return deletePhoto(id, uuid((await params).fileId), actor);
  });
}
