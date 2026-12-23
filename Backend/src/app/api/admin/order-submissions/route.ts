import type { NextRequest } from "next/server";
import { endpoint, operator, query } from "@/lib/operations/core";

import { filters, list } from "@/lib/orders/submissions";
export function GET(req: NextRequest) {
  return endpoint(async () => {
    await operator(req);
    return list(filters.parse(query(req)));
  });
}
