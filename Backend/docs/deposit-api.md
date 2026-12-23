# 예치금 API (CNY)
고객은 MAIN/SUB 모두 조회·다운로드만 가능하다. 모든 API는 기존 Bearer JWT 또는 인증 쿠키가 필요하다.
운영자 쓰기는 활성 ADMIN/SUPER_ADMIN만 가능하다. 모든 수기 등록·취소는 승인 대기로 저장하며 SUPER_ADMIN 승인 후 잔액에 반영한다. 최고관리자 본인 등록도 동일하다. 고객 MAIN/SUB는 읽기 전용이다.
고객사 범위는 JWT accountId로 결정한다. 운영자 URL의 accountId는 UUID다.

## 고객
- GET /api/deposit: { summary: { balance, totalCharged, totalUsed, asOf, currency, next }, alerts, remittanceAccounts, invoices, capabilities }
- GET /api/deposit/transactions?type=all&period=3m&page=1&pageSize=10: { items, total, page, pageSize }
- GET /api/deposit/transactions/export: 동일 조건의 전체 XLSX, 최대 10000건. 기간 생략 시 전체 기간. 금액과 잔액은 숫자 셀. 거래 목록의 descriptionCode=PURCHASE_ORDER이면 사입 상품 주문 번역을 사용하며 그 외에는 description 원문을 표시한다.
- GET /api/deposit/alerts?page=1&pageSize=10: { items, page, pageSize }
- GET /api/deposit/invoices/{id}/download: 본인 고객사 PDF만 첨부파일로 응답. 없거나 타사 파일은 404.

금액은 정확한 십진수 문자열이며 CNY 고정. 프론트 표시 단계에서 포맷한다.
거래 items는 id, date(YYYY-MM-DD), description, orderId(선택), amount, type(in/out), balance, reversalOf.
기간은 현재 DB 날짜 기준 3m/6m/1y/all, type은 all/in/out, pageSize는 1~100.
잔액은 기간 필터 전에 전체 거래의 거래일·등록시각·ID 순으로 계산한다.
요약 totalCharged/totalUsed는 정정 포함 전체 양수/음수 흐름 합계다.
asOf는 마지막 등록 시각(빈 내역은 null), next는 없으면 null.
알림 읽음은 /api/notifications 및 /api/notifications/{id}/read에서 관리한다. 기존 /api/deposit/alerts 응답은 유지한다.
송금 계좌 미등록 시 빈 배열, 인보이스 미등록 시 빈 배열이다. 다운로드 버튼은 invoices 유무로 제어한다.

## BEN 운영자
공통 경로: /api/admin/accounts/{accountId}/deposit
- GET /transactions: 고객 거래 목록과 같은 쿼리
- POST /transactions: { amount: "10000.00", description: "TT 입금", occurredOn: "2026-11-18", orderCode?: "BEN-2026-001", requestKey: UUID }
- POST /transactions/{id}/reverse: { description: "금액 오입력 취소", occurredOn: "2026-11-18", requestKey: UUID }
- POST /schedules: { label: "출고 잔금", amount: "12000.00", dueOn: "2026-12-01" }
- PATCH /schedules/{id}: { status: "PENDING" | "COMPLETED" | "CANCELLED" }
- POST /alerts: { type: "correction" | "topup" | "confirmed", message: "...", link?: "history" | "invoice" }
- POST /invoices: multipart/form-data의 file(PDF, 최대 2MB)

거래 등록·취소 성공 202(DepositRequest), 그 외 등록201/일정 상태 변경200. 승인 API와 응답은 [operations-api.md](operations-api.md) 참조. 입력 오류 400, 미인증 401, 권한 없음 403, 타사/없는 리소스 404, 중복 취소·요청키 충돌 409.
입출금 원본 수정/삭제 API는 제공하지 않는다. 취소 거래를 추가한 후 올바른 금액의 새 거래를 등록한다.
동일 고객사 requestKey 재시도는 같은 내역을 반환하고, 내용이 다르면 409.
예정 완료는 잔액을 변경하지 않는다. 실제 출금은 운영자가 음수 거래를 요청하고 최고관리자가 승인한다.
현재 음수 잔액은 허용한다. 별도 잔액 조정 필드를 제공하지 않는다.
신규 PDF는 설정된 private object storage로 저장한다. 과거 DB base64 파일은 호환 읽기를 유지한다.

## 데이터
deposit_requests(승인 요청) / operator_notifications(운영 알림) / deposit_transactions(승인 원장) / deposit_schedules / deposit_alerts / deposit_invoices / remittance_accounts.
remittance_accounts는 운영팀이 bank, swift, account, holder, address, active 값을 사전 등록한다.
프론트 코드는 이 작업에서 수정하지 않았다. 수기 등록 응답202와 승인 API를 연결해야 한다.


## 파일 저장 (2026-12-02)
신규 업로드는 운영 S3 / 로컬 디스크에 저장합니다. 기존 URL·응답·권한은 유지하며 저장소 장애는 503 STORAGE_UNAVAILABLE입니다. 기존 DB 파일도 조회할 수 있습니다. 상세: [storage.md](./storage.md).

## 서버 페이지네이션

GET /api/deposit/alerts는 현재 회사의 items, total(전체 알림 수), page, pageSize를 반환한다.

## TT 송금 안내

GET /api/deposit의 remittanceAccounts에서 holder는 수취인, holderAddress는 수취인 주소, bank는 은행명, address는 은행 주소, swift와 account는 각각 SWIFT와 계좌번호다. 기존 수취인 주소 미등록이면 null이다. 활성 계좌만 응답한다.

확인된 여섯 문자열 필드를 JSON으로 표준 입력에 전달해 `node --env-file=.env.local scripts/register-tt.mjs`를 실행한다. 원격 DB는 CONFIRM_TT_DATABASE에 해당 호스트명을 명시해야 한다. 같은 swift·account가 있으면 누락된 수취인 주소만 보완한다. 기존 값 충돌 시 중단한다. DB 마이그레이션은 송금 정보를 등록하지 않는다.

## 승인 안내의 잔액 방향

GET /api/deposit의 alerts, GET /api/deposit/alerts의 items 및 GET /api/notifications의 alerts에서 신규 승인 안내는 기존 type=confirmed를 유지하고 direction과 amount를 추가한다. CREDIT는 실제 잔액 증가, DEBIT는 감소다. amount는 양수 절댓값을 소수 둘째 자리까지 문자열로 반환한다(CNY). 100위안 입금 취소 승인은 {"type":"confirmed","direction":"DEBIT","amount":"100.00"}이다. 과거 안내와 수동 안내는 두 값이 null일 수 있으며 본문으로 방향을 추정하지 않는다.
