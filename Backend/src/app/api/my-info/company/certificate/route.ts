import type { NextRequest } from "next/server";
import { downloadCertificate, replaceCertificate } from "@/lib/certificates";
import { endpoint } from "@/lib/operations/core";
import { customer } from "@/lib/orders/service";
import { AppError } from "@/lib/http";

async function owner(req: NextRequest) {
  const actor = await customer(req);
  if (actor.memberType !== "MAIN" || actor.role !== "OWNER")
    throw new AppError(403,"OWNER_REQUIRED","메인 계정만 이용할 수 있습니다.");
  return actor.accountId;
}

export function GET(req: NextRequest) {
  return endpoint(async () => downloadCertificate(await owner(req)));
}

export function PUT(req: NextRequest) {
  return endpoint(async () => replaceCertificate(req,await owner(req)));
}
