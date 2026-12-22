import type { NextRequest } from "next/server";
import { customerAdmin } from "@/lib/admin-customers/auth";
import { downloadCertificate } from "@/lib/certificates";
import { endpoint, uuid } from "@/lib/operations/core";

export function GET(req: NextRequest, {params}: {params:Promise<{accountId:string}>}) {
  return endpoint(async () => {
    await customerAdmin(req);
    return downloadCertificate(uuid((await params).accountId));
  });
}
