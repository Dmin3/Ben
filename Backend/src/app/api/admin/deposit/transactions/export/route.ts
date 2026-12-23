import type { NextRequest } from "next/server";
import { endpoint, operator, query } from "@/lib/operations/core";
import { workbook } from "@/lib/operations/workbook";
import { globalDeposits, depositQuery } from "@/lib/operations/overview";
export async function GET(req: NextRequest) {
  return endpoint(async () => {
    await operator(req);
    const { items } = await globalDeposits(
      depositQuery.parse(query(req)),
      true,
    );
    return workbook(
      "예치금 승인 내역",
      ["거래일", "고객사", "내용", "주문번호", "금액 (CNY)"],
      items.map((r) => [
        r.occurredOn,
        r.customerName,
        r.description,
        r.orderCode,
        r.amount,
      ]),
      [5],
    );
  });
}
