# 사입 API 계약

- 사입 주문 목록·상세와 생성 응답에 purchaseItemCount(서로 다른 상품 ID 수), productNumbers(주문 시점의 중복 제거 품번 배열)를 제공한다. 색상·사이즈만 다른 동일 상품은 한 품목이다.
- 신규 사입 orderCode는 생산·물류와 동일한 BEN-YYYY-0001 형식의 공통 순번이다. 기존 주문번호와 UUID는 유지된다. 관리자 revert는 주문 상태만 이동하며 원장을 재처리하지 않는다.

- 프론트 코드는 변경하지 않는다. 기본 경로 `/api/purchase`, 운영자 경로 `/api/admin/purchase`.
- JWT Bearer 또는 기존 로그인 쿠키. 운영자는 SUPER_ADMIN/ADMIN, 고객은 MAIN/SUB. 고객만 장바구니와 주문 생성 가능.
- 기존 accountId는 신규 공개 설정 없이 등록할 때 생략·null이면 공용, UUID면 단일 고객사 전용. PATCH에서 공개 설정을 모두 생략하면 기존 범위를 유지한다. 판매 중지 또는 soldOut=true인 상품은 담기와 주문을 차단한다.
- 추가 필드 category, productName, source(market/1688/taobao), productUrl, saleUnit, boxQuantity, soldOut, shopMemo(운영자 전용), optionGroups. 시장은 market·shopNumber, 온라인은 HTTP(S) productUrl 필수. 기존 market·shopNumber에 저장된 온라인 값은 유지되므로 수정 시 새 필드를 명시한다.
- saleUnit=box이면 boxQuantity 필수. unitPrice와 수량, MOQ는 판매 단위 기준이며 박스 입수는 참고값이다. 예시 optionGroups=[{"name":"재질","values":["면","린넨"]}]. sizes × colors × 추가 옵션 조합은 총 500개 이내. 추가 옵션을 변경하려면 전체 배열을 PATCH한다. variants[].options로 선택 조합을 확인한다.
- 기존 주문 응답의 status=PLACED는 결제 접수 상태다. workflow.stage, step, steps, progress, status, version으로 진행 상황을 조회한다. 단계 변경은 orders-api.md 참고.
- 사진 최대 10장, 배열 순서 첫 장이 대표. 자유 입력 컬러/사이즈 조합별 variant ID로 주문한다. 삭제된 옵션은 비활성화하고 과거 주문은 보존한다.
- 장바구니는 accountId+userId 단위. 주문 조회는 고객사 단위이며 주문자를 기록한다.
- 금액은 CNY 소수 둘째 자리 문자열. 부동소수점 대신 정수 단위로 계산한다.
- MOQ는 주문에서 선택한 해당 상품의 모든 옵션 수량 합계 기준. 장바구니 저장 중에는 미달 가능.
- 주문 요청에 requestKey(UUID), cartItemIds, expectedTotal, shippingMethod(SEA/AIR)를 전달한다. 최신 합계와 다르면 409 PRICE_CHANGED. 동일 요청키 재시도는 기존 주문 반환, 다른 본문이면 409.
- 회사 예치금 잠금 → 상품/장바구니 검증 → 주문 및 스냅샷 → 예치금 차감 → 선택 행 삭제를 한 트랜잭션으로 처리한다. 실패 시 모두 롤백.
- 배송비 정책 미정: 배송 방식만 기록하며 이번 차감액은 수수료 포함 상품대금이다. 배송비 무료라는 의미는 아니다.

## 엔드포인트

| 메서드/경로 | 기능 |
| --- | --- |
| GET /api/purchase/products | 공개 상품 검색, 시장 필터, 페이지 조회 |
| GET /api/purchase/products/{id} | 상품/사진/활성 옵션 상세 |
| GET, POST /api/admin/purchase/products | 운영자 조회/등록 |
| PATCH /api/admin/purchase/products/{id} | 상품 정보/옵션/사진 순서/판매 여부 수정 |
| POST /api/admin/purchase/products/import | 일괄 상품 등록 |
| POST /api/admin/purchase/products/{id}/images | multipart file 업로드 |
| DELETE /api/admin/purchase/products/{id}/images/{imageId} | 사진 제거 |
| GET /api/purchase/images/{imageId} | 인증된 사용자 이미지 조회 |
| GET /api/purchase/cart | 본인 장바구니 및 최신 합계 |
| PUT /api/purchase/cart/items | variantId별 수량 설정(추가가 아닌 절대 수량) |
| DELETE /api/purchase/cart/items/{id} | 본인 장바구니 행 삭제 |
| POST /api/purchase/orders | 선택 행 주문, 예치금 차감 |
| GET /api/purchase/orders | 고객사 주문 목록 |
| GET /api/purchase/orders/{id} | 고객사 주문 상세 |
| GET /api/admin/purchase/orders | 운영자 전체 주문 조회 |
| GET /api/admin/purchase/orders/{id} | 운영자 주문 상세 |

## 요청 예시

상품 등록: `{"market":"완지아","shopNumber":"3F221","productNumber":"22001#","unitPrice":"35.00","sizes":["F"],"colors":[{"name":"블랙","hex":"#000000"}],"moq":10,"leadTime":"3~5일","memo":"고객 노출 메모","active":true}`

상품 수정은 등록 필드 중 변경할 필드만 전달. sizes/colors 변경 시 해당 목록 전체 교체. 같은 이름 조합은 variant ID 유지. 사진 순서 변경은 imageIds 배열에 해당 상품의 모든 사진 ID를 순서대로 전달.

장바구니: `{"variantId":"UUID","quantity":20,"note":"택 제거 요청"}`. 동일 상품의 옵션별 요청사항을 저장한다.

주문: `{"requestKey":"UUID","cartItemIds":["UUID"],"expectedTotal":"700.00","shippingMethod":"SEA"}`

목록: `?page=1&pageSize=20&q=22001&market=완지아`. 응답 `{items,total,page,pageSize}`.

상품 사진은 JPEG/PNG/WebP, 파일당 최대 5MiB. 현재 저장소 설정이 없으므로 별도 이미지 테이블에 저장하며 목록에서는 내용 제외. 운영 S3 연결 시 저장 계층 교체 가능.

## 엑셀 일괄 등록
- `POST /api/admin/purchase/products/import`: multipart `file`로 최대 2MiB의 .xlsx 전달. 첫 시트에 최대 100상품.
- 신규 양식은 사입 품목 한 시트. 1~5행 안내와 예시는 저장하지 않는다. 6행 헤더 유지, 7~106행 입력. K열 코드 apparel, shoes, bag, goods, living, etc. J열은 고객번호 또는 ALL 필수. 이전 17열 양식도 허용한다.
- 구형 전체 공개 9열 파일의 첫 행 헤더 순서: `market, shopNumber, productNumber, unitPrice, sizes, colors, moq, leadTime, memo`.
- 사이즈/컬러는 `F|XL`, `블랙|진청`처럼 |로 구분한다. 수식은 허용하지 않는다.
- 사진은 등록 후 별도 업로드. 컬러 HEX는 상품 수정 API에서 설정 가능.
- JSON `{ "items": [상품등록본문, ...] }`도 지원한다. 중복/검증 실패 시 전체 미등록.
- 컬러/사이즈 각 50개, 조합은 상품당 최대 500개.

## 오류 및 재시도
- 400: VALIDATION_ERROR, INVALID_IMPORT_ROW(행 번호 포함), INVALID_HEADERS, INVALID_IMAGE, INVALID_IMAGE_ORDER, VARIANT_LIMIT
- 401/403: 로그인 없음 또는 권한 없음
- 404: 상품/주문 없음 또는 본인 장바구니 항목 아님
- 409: DUPLICATE_PRODUCT, PRODUCT_UNAVAILABLE, IMAGE_LIMIT, MOQ_NOT_MET, PRICE_CHANGED, INSUFFICIENT_BALANCE, IDEMPOTENCY_CONFLICT
- 주문 응답을 받지 못했을 때만 동일 requestKey와 동일 본문으로 재시도. 가격/선택 항목을 바꾸면 새 requestKey 사용.
- SUB는 주문을 통한 예치금 사용 가능. 예치금 수기 등록/취소 API 권한은 운영자 전용으로 유지.
- 주문 상태는 현재 PLACED. 취소·환불·진행 상태 변경과 배송비 계산은 이번 범위에 포함하지 않는다.

## 로컬 검증
```powershell
$env:BEN_PURCHASE_DB_TEST='1'
$env:BEN_PURCHASE_HTTP_TEST='1' # localhost:3000 실행 필요
$env:BEN_INVITATION_DB_TEST='1'
$env:BEN_DEPOSIT_DB_TEST='1'
npm test
```
테스트 전용 사용자/고객사/상품/주문/예치금과 Redis 세션을 생성하고 종료 시 정리한다. 운영 DB에서 실행하지 않는다.


## 파일 저장 (2026-12-02)
신규 업로드는 운영 S3 / 로컬 디스크에 저장합니다. 기존 URL·응답·권한은 유지하며 저장소 장애는 503 STORAGE_UNAVAILABLE입니다. 기존 DB 파일도 조회할 수 있습니다. 상세: [storage.md](./storage.md).

## 사입 엑셀 원본
0020 마이그레이션 후 사입 엑셀 등록 시 원본을 보관하고 `purchase_import_files`에 원본명, 바이트 수, 등록자, 시각, 저장 키와 상품 ID 목록을 기록한다. 상품과 보관 기록은 한 트랜잭션으로 처리하며 실패하면 업로드 파일 삭제를 시도한다. JSON 요청은 보관 대상에서 제외한다. 별도 원본 다운로드 API는 없다.

## 서버 페이지네이션

GET /api/purchase/products 및 /api/admin/purchase/products에 newOnly=true(최근 7일), sort=recent|priceLow|priceHigh 적용 후 page·pageSize로 조회한다.

## 관리자 상품 공개 대상

POST /api/admin/purchase/products 및 PATCH /api/admin/purchase/products/{id}에서 아래 중 하나를 전달한다.

- 전체 공개는 `{"visibility":"ALL"}`
- 지정 공개는 `{"visibility":"SELECTED","accountIds":["고객사 UUID 1","고객사 UUID 2"]}`. 배열만 보내도 지정 공개로 처리한다.
- 기존 accountId와 동시 지정, 비어 있는 지정 대상, 존재하지 않는 고객사는 400. 변경 시 전체 대상 목록을 교체한다.
- 관리자 응답은 visibility, accountIds를 제공한다. 고객 응답에는 다른 고객사 ID가 포함되지 않는다. 공개 해제 후 검색·목록·상세·이미지·장바구니·신규 결제에서 제외한다. 기존 결제 내역은 보존한다.

## 확장 엑셀과 목록 사진 (PR #33)

관리자 GET /api/admin/purchase/products/import로 양식을 내려받고 동일 경로에 multipart file로 POST한다. 기존 9열은 공용 상품으로 계속 지원한다. 확장판은 다음 17열의 순서를 유지한다.

```text
market,shopNumber,productNumber,unitPrice,sizes,colors,moq,leadTime,memo,customerNos,category,productName,source,productUrl,saleUnit,boxQuantity,optionGroups
```

- customerNos는 ALL(전체) 또는 고객 목록에 표시되는 고객번호를 |로 구분한다. 예: 00123|00456. 앞자리 0이 유지되도록 텍스트로 입력한다. customer_no가 null인 회사만 기존 표시값인 code를 사용한다. 비어 있거나 중복·미등록·모호한 번호가 있으면 전체를 거부한다.
- source는 market(기본), 1688, taobao. 시장은 market·shopNumber, 온라인은 productUrl이 필수다. 상품명은 productName, 카테고리는 category다.
- saleUnit은 pcs(기본), ea, pair, set, box 중 하나다. box는 boxQuantity 양의 정수가 필수다. optionGroups 예시: 소재=면|린넨;핏=기본|오버. sizes, colors도 |로 나눈다. 기존 2MiB, 첫 시트 100개, 수식 금지, 조합 500개 제한을 적용한다.
- GET /api/purchase/images/{imageId}?size=thumb 또는 상품 조회 images[].thumbnailUrl은 최대 360px WebP다. 원본은 url을 사용한다. 권한 확인 후 If-None-Match 일치 시 304, 변환 실패는 422다.

사입 주문 목록·상세에 totalQuantity(옵션 수량 합계), dueDate(YYYY-MM-DD 또는 null) 추가. 납기 입력은 orders-api.md의 관리 API 참조.
