import { NextRequest, NextResponse } from "next/server";
import { depositAuth } from "@/lib/deposits/auth";
import { alertPage } from "@/lib/deposits/repository";
import { listQuery } from "@/lib/deposits/schemas";
import { jsonError } from "@/lib/http";
export async function GET(req: NextRequest) {
 try { const auth = await depositAuth(req); const q = listQuery.parse(Object.fromEntries(req.nextUrl.searchParams)); return NextResponse.json(await alertPage(auth.accountId, q.page, q.pageSize)); }
 catch(e) { return jsonError(e); }
}
