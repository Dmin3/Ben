import type { NextRequest } from "next/server";
import { endpoint, operator, uuid } from "@/lib/operations/core";
import { uploadPhoto } from "@/lib/orders/oem";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return endpoint(async () => {
    const actor = await operator(req);
    const id = uuid((await params).id);
    return uploadPhoto(req, id, actor);
  });
}
