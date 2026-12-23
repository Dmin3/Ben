import { NextRequest } from "next/server";
import { depositAuth } from "@/lib/deposits/auth";
import { listTransactions } from "@/lib/deposits/repository";
import { listQuery } from "@/lib/deposits/schemas";
import { workbook } from "@/lib/operations/workbook";
import { jsonError } from "@/lib/http";
export async function GET(req: NextRequest) {
 try {
  const auth = await depositAuth(req);
  const result = await listTransactions(auth.accountId, listQuery.parse({period:"all",...Object.fromEntries(req.nextUrl.searchParams)}), true);
  return await workbook("예치금 거래내역",["거래일","내용","주문번호","금액 (CNY)","잔액 (CNY)"],result.items.map(r=>[r.date,r.description,r.orderId,r.amount,r.balance]),[4,5]);
 } catch(e) { return jsonError(e); }
}
