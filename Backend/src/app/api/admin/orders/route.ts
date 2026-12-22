import type { NextRequest } from "next/server";
import { endpoint, operator, query } from "@/lib/operations/core";
import { filters } from "@/lib/orders/workflow";
import { list } from "@/lib/orders/service";

export async function GET(req: NextRequest) {
  return endpoint(async () => {
    await operator(req);

    return list(filters.parse({ ...query(req), status: req.nextUrl.searchParams.getAll("status").join(",") || undefined }));
  });
}
