# 운영 API 연동 안내 — 2026-12-06

기계 명세: [operations-openapi.json](operations-openapi.json), 통합 진입점: [openapi.yaml](openapi.yaml).
제작관리·사입 신규 업무는 제외했다. 프론트 파일은 수정하지 않았다.

## 확정 권한

| 기능 | ADMIN | SUPER_ADMIN | 고객 MAIN/SUB |
|---|---|---|---|
| 수기 예치금 등록·취소 | 승인 대기로 등록 | 본인 건도 승인 대기 | 불가 |
| 예치금 승인·반려 | 불가 | 가능, 본인 등록 승인 가능 | 불가 |
| 예치금 조회 | 전체 고객사 | 전체 고객사 | 자기 고객사 승인 거래만 |
| 공장 관리·공지 작성 | 가능 | 가능 | 연결 공장·대상 공지 조회 |
| 운영자 생성·권한·상태 관리 | 불가 | 가능 | 불가 |
| 재무 조회·입력·확정·재개방 | 불가 | 가능 | 불가 |

DB BEN_ADMIN이 외부 ADMIN이다. 예전 기획서의 MANAGER/FINANCE/READONLY 역할은 사용하지 않는다.
재무는 전부 CNY 수기 입력, 금액은 십진 문자열이다. 예치금 마이너스 잔액 허용.

## 공통 계약

- Bearer JWT 또는 ben_access_token 쿠키. 실시간 역할·활성 상태 확인.
- 목록 기본 page=1/pageSize=20, 최대100. 검색 q는 공장·공지·운영자·예치금에서 지원.
- 신규 운영 API 성공 JSON은200. 기존 예치금 수기 등록·취소 POST는 **201 거래 생성 → 202 승인 요청 생성**으로 변경.
- 오류 `{error:{code,message,details?}}`. 400 입력,401 미인증,403 권한,404 없음/타사/비공개,409 충돌,413 파일 크기.
- 날짜 YYYY-MM-DD, 시각 오프셋 포함 ISO8601. 금액 소수2자리 이내, 정수 센트로 합산.
- PUT은 전체 저장. 선택 필드 생략 시 기본값으로 초기화되므로 조회값을 함께 전송한다.

## 예치금 승인 흐름

1. 기존 POST `/api/admin/accounts/{accountId}/deposit/transactions`에 수기 등록.
2. 202 응답 id는 **승인 요청 UUID**. status=PENDING, transactionId=null. 잔액 선반영 금지.
3. GET `/api/admin/deposit/requests?status=PENDING`: accountId/createdBy/q/type(all,in,out)/from/to/page/pageSize 필터.
4. 최고관리자 POST `/api/admin/deposit/requests/approve`: `{ "ids": ["요청 UUID"] }`.
5. 승인 후 APPROVED/reviewedBy/reviewedAt/transactionId가 채워지고 고객 원장·잔액·확인 알림 반영.
6. 반려 POST `/api/admin/deposit/requests/reject`: `{ "ids": ["요청 UUID"], "reason": "증빙 확인 필요" }`. 사유 필수, 잔액 불변, 등록자 알림.
7. 취소는 POST `/api/admin/accounts/{accountId}/deposit/transactions/{거래 UUID}/reverse`. 반대 금액의 PENDING 요청을 만들며 승인 후 반영.

등록 예시:
```json
{"amount":"10000.00","description":"TT 입금","occurredOn":"2026-12-06","requestKey":"0d737b2c-27b9-4b51-8595-7ef9a024b355"}
```
취소 입력은 description/occurredOn/requestKey. amount는 서버가 원본에서 계산한다.

- 단건/선택/전체 선택은 같은 승인 API, 최대100 IDs. 화면에서 조회·선택한 ID를 명시하며 나중에 생긴 요청을 묵시적으로 승인하지 않는다.
- 같은 고객사·requestKey·내용 재시도는 같은 요청, 내용 다르면409. 반려 후 수정 재등록은 새 requestKey.
- 원본 거래 수정·삭제 없음. 취소 거래의 재취소 불가. 승인/반려 배치는 하나의 트랜잭션으로 전체 성공/실패.
- 같은 처리 상태 재시도는 기존 결과, 반대 상태 재처리는409. 동시 승인도 원장 한 번만 생성.
- currentBalance는 승인 잔액, projectedBalance는 **해당 한 요청** 반영 예상값. 선택 여러 건 누적액은 합산 필요. 실제 승인에서는 최신 DB 상태 사용.
- GET `/api/admin/deposit/transactions`는 승인 원장(과거 거래 포함), `/requests`는 신규 승인 요청·처리 이력. 연결된 두 항목 중복 합산 금지.
- GET `/api/admin/deposit/summary`: balance/monthIn/monthUsed/pending:{count,amount}/currency/approvalRequired:true/allowNegativeBalance:true. pending.amount는 부호 있는 순합.
- 고객 `/api/deposit`, `/api/deposit/transactions`에 대기/반려는 노출하지 않는다. 과거 원장은 재승인하지 않는다.
- 중지 고객사는 승인 불가, 반려 가능. 별도 사입 주문 자동 차감 흐름은 이번 수기 승인 변경 대상이 아니다.

## 서비스 내 알림

- GET `/api/admin/notifications`: 본인 items/total/unread/page/pageSize.
- POST `/api/admin/notifications/{id}/read`: 본인만 읽음 처리, 타인404.
- 유형 DEPOSIT_PENDING/DEPOSIT_APPROVED/DEPOSIT_REJECTED. 등록 시 활성 최고관리자, 결과는 등록자에게 알림.
- GET `/api/notifications`: 고객 notices/alerts/orders 배열, 각각 페이지 적용.
- POST `/api/notifications/{id}/read`: `{source:"NOTICE" 또는 "DEPOSIT" 또는 "ORDER"}`.
- 주문 알림은 회사 전체 MAIN/SUB에 제공한다. orders[].id는 주문 이벤트 ID이고 orderId는 주문 UUID다. 읽음은 사용자별로 저장하며 타사 이벤트는 404다. request_info/request_qc/approve/reject/restore/quote/schedule/advance/revert/complete를 노출한다. 기존 이력도 조회된다.
- 고객이 보완·QC 답변을 보내면 담당자와 보조 담당자의 알림함에 ORDER_REPLY(resourceId=주문 UUID)가 생성된다. 활성 담당자가 없으면 활성 운영자 전체에게 전달한다. 서비스 내 알림만 지원한다.

## 공장

| API | 기능 |
|---|---|
| GET/POST `/api/admin/factories` | 검색·status(ALL/ACTIVE/INACTIVE) 목록/등록 |
| GET/PUT `/api/admin/factories/{factoryId}` | 내부 상세/전체 수정 |
| PUT `…/{factoryId}/accounts/{accountId}` | `{status:"ACTIVE" 또는 "ARCHIVED"}` 거래 연결/해제 |
| POST `…/{factoryId}/notes` | `{content:"내부 메모"}`, 최대5000자 |
| GET/POST `…/{factoryId}/issues` | 목록/등록 |
| PATCH `…/{factoryId}/issues/{issueId}` | `{resolved:true}` |

등록 필수 code/name/region/primaryCategory. code는 영숫자·하이픈·밑줄.
선택 legalName/countryCode(CN)/address/grade(GOOD,EXCELLENT)/status/tags/managerUserId/items/capacity/moq/lead/sample/payment/contactName/contactTitle/wechat/phone/email.
목업 nameKo/nameCn/category는 name/legalName/primaryCategory로 매핑한다.
상세 `{factory,internal,tags,accounts,notes}`. internal 연락처·거래 조건·담당자, notes는 고객 조회에서 제외.
이슈 `{accountId,type:"DELAY|DEFECT|ETC",title,orderCode?,occurredAt}`. 활성 거래 연결 필요.
고객은 기존 `/api/factories` 사용. 연결 해제/공장 비활성 이후 고객 접근 차단.

## 공지·첨부

- 운영 GET/POST `/api/admin/notices`, GET/PUT/DELETE `/api/admin/notices/{noticeId}`. DELETE는 ARCHIVED 보관.
- 고객 GET `/api/notices`, GET `/api/notices/{noticeId}`, POST `…/{noticeId}/read`. views는 중복 없는 읽은 사용자 수.
- 입력 title(200)/body(20000)/audience(ALL,SELECTED)/accountIds(최대500)/status(DRAFT,PUBLISHED,ARCHIVED)/pinned/popup/startsAt/endsAt(null가능).
- ALL은 accountIds=[], SELECTED는 하나 이상. 기간 밖·초안·보관 공지는 고객 비공개. MAIN/SUB 모두 대상이면 열람.
- body는 일반 텍스트, HTML로 그대로 삽입하지 않는다. 프론트에서 작성값으로 미리보기 구성.
- GET/POST `/api/admin/factories/{factoryId}/files`, `/api/admin/notices/{noticeId}/files`.
- DELETE `…/files/{fileId}`, GET `…/files/{fileId}/download`.
- 고객 GET `/api/factories/{factoryId}/files/{fileId}/download`, `/api/notices/{noticeId}/files/{fileId}/download`. 공지 첨부 목록 GET `/api/notices/{noticeId}/files`.
- multipart file, 공장 visibility=INTERNAL 기본/CUSTOMERS. 최대10MiB, PDF/PNG/JPEG/WebP 실제 MIME·시그니처 검사.
- CUSTOMERS 파일은 연결 고객사 공개, INTERNAL은 운영자 전용. 인증된 다운로드가 로컬/S3/서명 CloudFront 파일을 읽어 전달.
- 이미 보호된 ben/invoices/ 저장 범위 재사용. 논리 소유권은 factory_files/notice_files로 구분, 객체키 미노출.
- 목업 객체키만 있고 실제 파일이 없으면409 LEGACY_FILE_UNAVAILABLE, 실제 파일 재등록 필요.

## 운영자·활동

- SUPER_ADMIN: GET/POST `/api/admin/staff`, PATCH `/api/admin/staff/{userId}`.
- 생성 `{email,name,password,systemRole:"BEN_ADMIN|SUPER_ADMIN",title?}`. 비밀번호10~128자. 내부 계정·자체 로그인 생성, **초대메일 발송 아님**.
- 수정 `{systemRole?,active?,name?,title?,reason}`. 사유와 변경 필드 하나 이상. 본인 비활성/강등·마지막 최고관리자 해제 차단. 권한/상태 변경 시 세션 폐기.
- ADMIN/SUPER_ADMIN GET `/api/admin/activities`: area/actorUserId/resourceId/from/to 필터. area는 CUSTOMER, DEPOSIT, FACTORY, NOTICE, STAFF, FINANCE, AUTH, ORDER(주문관리), OEM(제작상품)을 지원한다. action은 저장된 코드 그대로 반환하며 화면에서 번역한다.
- 영역/대상/행위자/사유/시각 기록. 비밀번호·토큰 미기록. 과거 모든 변경 이력을 소급 생성하지 않는다.

## 재무: CNY 수기 월 마감

SUPER_ADMIN 전용. capital/sales 두 종류.
- GET `/api/admin/finance/{capital|sales}?year=2026`.
- GET/PUT `/api/admin/finance/{capital|sales}/{month}`, month=2026-12.
- POST `…/{month}/confirm`, `…/{month}/reopen`: `{expectedRevision:1,reason:"월 마감"}`.
- GET `…/{month}/export`: 한국어 제목·숫자 금액의 XLSX.

자본금 저장:
```json
{"expectedRevision":0,"data":{"capital":[{"key":"initial","label":"자본금","amount":"100000.00"}],"holdings":[{"key":"bank","label":"은행 보유금","amount":"90000.00"}]}}
```
매출 data는 `{"lines":[{"key":"shipping","label":"운송","sales":"10000.00","profit":"1200.00"}]}`.
배열1~100줄, key 중복 불가. 신규 expectedRevision=0, 수정은 조회 revision. 동시 수정409 REVISION_CONFLICT.
확정 후 수정409 FINANCE_LOCKED, 사유 기록 후 재개방. totals는 자본금합/보유금합/차액 또는 매출합/이익합.
예치금 자동 연동·환율·업무별 자동 계산식 없음.

## 대시보드·검색·복구

- GET `/api/dashboard`: memberCount/factoryCount/balance/currency/notices + orders, todos, stepCounts, kindCounts, filterCounts.
- GET `/api/admin/dashboard`: customerCount/activeFactories/pendingMembershipRequests/deposit + newOrders, lastIncoming, active, delayed, shipToday, shortage, stepCounts, monthly, topCustomers, issues (CNY, Asia/Seoul).
- GET `/api/search?q=...`, `/api/admin/search?q=...`: notices/factories/customers/orders/oemProducts/purchaseProducts, 종류별10개. 고객 검색에 타 고객사 목록 없음.
- 검색은 주문번호·품명·고객명·내부 코드·사입 주문 품번, OEM명·카테고리, 사입 품명·품번·시장·가게번호 등을 지원한다. 고객은 자사 주문, 자사 공개 OEM, 공용 또는 자사 판매 활성 상품에 한정된다. 관리자용 가게 메모와 품질 메모는 검색하지 않는다.
- 집계일 today는 한국 날짜. stepCounts는 production/purchase/logistics의 단계 순서별 active 건수 배열이다. 고객 orders는 pending/needs_info/active만 반환한다. workflowStatus는 원본 상태, status는 홈 배지, filters는 중복 가능한 칩이다. kindCounts는 전체와 종류별 건수, filterCounts는 all/종류별 칩 건수다.
- 고객 todos는 info(보완), qc(명시적 검품 확인 요청), delay(희망 납기 경과), deposit(음수 잔액, orderId=null)이다. QC는 고객 답변 또는 다음 단계 이동 시 해제한다.
- 관리자 newOrders/lastIncoming은 pending 건수와 최근 대기 주문이다. active/delayed/shipToday는 {value,diff}이며 diff는 전일 종료 시점 이력 대비 증감이다. 지연은 active 중 dueDate가 오늘보다 이른 주문, 출고 예정은 active 중 shipDate가 오늘이고 통관·배송 전인 주문이다. shortage는 예치금 잔액 0 미만인 고객사 수다. issues는 대기·지연·보완·검품·부족 중 최근 20개다.
- monthly는 1월부터 12월까지 [전년,올해] CNY 문자열 배열이다. topCustomers는 오늘 포함 30일 사용액 상위 20개사와 같은 기간 생성된 반려 제외 주문 수다. 두 금액 모두 거래일 기준 확정 원장의 음수 사용액 절댓값으로 집계하며 취소된 원거래와 취소분은 제외한다. 운송정산은 보류한다.
- 기존 `/api/my-info` account.memberLimit 추가, 프론트 고정20 대신 사용 가능.
- SMS send/verify purpose에 ACCOUNT_RECOVERY/PASSWORD_RESET 추가. 목적 전용 일회용 verificationToken 필요.
- POST `/api/auth/recovery/account`: `{phone,verificationToken}` → items[{memberId,email,loginId,accountCode,memberType,authMethod}].
- POST `/api/auth/recovery/password`: `{phone,verificationToken,memberId,newPassword}` → `{reset:true}`. SSO_ONLY 불가, 사용자 모든 세션 폐기.
- 동시 SMS verify에도 토큰 하나만 발급, 5회 실패 제한 원자 처리. 재설정과 이전 비밀번호 로그인 경쟁 차단.

## 적용·검증

로컬 migration0013(운영 테이블/공장 파일 공개 범위),0014(예치금 요청/운영 알림) 적용. 운영 미적용.
Backend에서 npm run db:migrate, npm run dev 후:
```powershell
$env:BEN_OPERATIONS_HTTP_TEST='1'
$env:BEN_ADMIN_CUSTOMERS_HTTP_TEST='1'
$env:BEN_INVITATION_DB_TEST='1'
$env:BEN_PURCHASE_DB_TEST='1'
$env:BEN_PURCHASE_HTTP_TEST='1'
$env:BEN_DEPOSIT_DB_TEST='1'
$env:BEN_TEST_BASE_URL='http://localhost:3000'
npm test
```
외부 SMS 발송 없이 로컬 Redis에 일회용 테스트 증명을 넣는다.
Postman 무인증 회귀: postman/collections/operations-auth-smoke. 동시성/역할/상태 전이는 src/lib/operations/operations.test.ts 실제 HTTP/DB/Redis 검증.
계약 재생성: node scripts/generate-operations-spec.mjs. 입력 검증과 명세를 함께 갱신한다.

## 서버 페이지네이션

GET /api/admin/activities?area=ORDER&pageSize=20 응답의 nextCursor를 URL 인코딩해 같은 조건의 cursor에 전달한다. null이면 끝이다. cursor가 있으면 page 오프셋을 무시한다. total은 필터 전체 건수다.

관리자 예치금 내역은 GET /api/admin/deposit/transactions/export, 요청은 GET /api/admin/deposit/requests/export로 받는다.
ADMIN/SUPER_ADMIN 전용. 각 목록과 동일한 조건을 적용하며 page, pageSize는 무시한다. 기간 생략은 전체 기간, 요청 상태 미지정은 모든 상태다. 대기와 반려는 각각 status=PENDING, status=REJECTED로 지정한다. XLSX 파일명은 Content-Disposition의 filename*를 사용한다.
거래 목록의 descriptionCode가 PURCHASE_ORDER인 경우 사입 상품 주문으로 번역하고 null이면 원문을 쓴다.

재무 data.rate(1 CNY당 KRW, 양수), capital[] 및 holdings[].krw(정수), 매출 data.cbm(0 이상), lines[].salesKrw/profitKrw(정수)를 선택 입력. CBM은 customs 행에 출력. CNY 필드는 계속 필수이며 합계 기준. 기존 label은 유지하므로 기존 양식 조회 시 별도 필드가 없으면 기존 파싱 사용.
