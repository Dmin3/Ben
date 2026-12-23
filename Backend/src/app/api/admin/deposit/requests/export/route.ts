import type { NextRequest } from "next/server";
import { endpoint, operator, query } from "@/lib/operations/core";
import { workbook } from "@/lib/operations/workbook";
import {
  listDepositRequests,
  requestQuery,
} from "@/lib/operations/deposit-approval";
export async function GET(req: NextRequest) {
  return endpoint(async () => {
    await operator(req);
    const { items } = await listDepositRequests(
      requestQuery.parse(query(req)),
      true,
    );
    return workbook(
      "예치금 요청 내역",
      [
        "거래일",
        "고객사",
        "신청자",
        "상태",
        "내용",
        "주문번호",
        "금액 (CNY)",
        "검토 사유",
      ],
      items.map((r) => [
        r.occurredOn,
        r.customerName,
        r.createdByName,
        r.status === "APPROVED"
          ? "승인"
          : r.status === "PENDING"
            ? "대기"
            : "반려",
        r.description,
        r.orderCode,
        r.amount,
        r.reviewReason,
      ]),
      [7],
    );
  });
}
