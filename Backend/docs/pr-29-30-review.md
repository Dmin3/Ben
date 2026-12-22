# 프론트 PR #29·#30 백엔드 검토

[수동 QA #29](https://github.com/honeyhyuni/Ben/pull/29)와 [목록 페이지 #30](https://github.com/honeyhyuni/Ben/pull/30)의 병합본 4469ac9 기준. 운영 배포 전 로컬 검토다.

## 이번 작업과 남은 화면 변경

- A. 자체 가입 및 SSO 회사 생성 시 원본 10자리를 보존한다. 번호가 없는 기존 회사는 메인이 PATCH /api/my-info/company에 businessNo를 보내면 된다. 이미 해시가 있다면 동일한 번호만 허용한다. 기존 번호를 다른 번호로 변경하는 기능은 없다. 고객사 메인과 관리자 고객 상세는 company.businessNo를 사용한다. 서브는 기존처럼 마스킹한다. 기존 company.businessNumberLast4는 관리자 상세 호환용이다. 프론트의 company-card.tsx는 현재 읽기 전용이고 관리자 상세는 끝 네 자리만 사용하므로 후속 변경이 필요하다.
- G. 기존 활동기록을 수정하지 않는다. GET /api/admin/activities?area=ORDER 또는 OEM을 허용했다. #29 admin-ko.ts에 주문관리, 제작상품 및 오더 동작 번역이 있다. 운영 프론트 업데이트와 settings/index.tsx의 AREAS에 두 값 추가가 필요하다.

## 1~4번 백엔드 구현 완료. 5번은 보류

추가 합의에 따라 3번은 승인 후 active 관리자 PATCH도 지원한다. TT 운영 계좌는 확인·등록 완료했고 FE는 #33에서 연결했다.

1. E·F. 이용 정지된 소셜 계정은 신규 온보딩과 구분해 ACCOUNT_DISABLED를 반환한다. 활성 계정이 여럿인 경우를 함께 테스트한다. schedule은 KST 과거 날짜를 거부하고 생산 advance에는 샘플 출고일, 양산 견적과 출고일을 요구한다. 최초 approve는 양산으로 곧바로 이동한다.
2. K·H. #29의 9번은 K로 대체한다. 완료·반려 목록은 서버 페이지를 사용하지만 진행 주문은 useAllOrders로 전부 받는다. 주문 다중 상태, 공장 ID, 지연·오늘 출고·확인 필요·대기·배송 중 필터와 개수, 음수 잔액 고객 필터를 우선한다. 목록 및 개수와 대시보드의 KST 기준을 일치시킨다. 제작상품은 공장·등록 경로·공장명·오더번호와 최근 제작·횟수·단가 정렬, 사입은 단가 정렬·7일 신상, 예치금 알림은 total을 추가한다. 이후 FE getAll 호출을 서버 필터+페이지로 교체한다.
3. J·I. PATCH /api/orders/{id}와 첨부 DELETE는 본인 회사의 pending·needs_info에만 허용한다. 결제된 사입 제외, kind 고정, 버전 불일치 409 STALE_ORDER 및 이벤트 기록. 기존 3번 수정 요청과 중복 범위를 확인한다. 사입은 전체 또는 지정 고객사 다중 공개로 확장하고 사진·장바구니·주문 권한도 동일하게 제한한다.
4. B·D. 메인 전용 사업자등록증 PUT/GET, 관리자 상세 다운로드 및 메타데이터. 회사당 1개, 10MB PDF/JPG/PNG/WebP, 교체 커밋 후 이전 객체 삭제. TT 계좌 주소 필드와 실제 계좌 확인 후 등록, FE 상수 제거.
5. 이전 4~6번. 샘플·QC·통관·마감 파일의 공개 범위, 출고 전 체크리스트·이슈·메모·분할금 차감, 고객 양식 일괄 접수가 남아 있다.

## L. DB 및 파일 성능

아래는 초기 검토표다. 로컬 0022에서 주문·첨부·제작사진·예치금·활동기록 복합 인덱스를 적용했다. 알림 읽음 조회 범위를 제한하고 활동기록 커서를 추가했다. 운영 데이터의 분포와 실행 계획을 확인하고 중복 인덱스는 피한다.

| 대상 | 확인 결과와 제안 |
|---|---|
| work_orders | 기존 (account_id, created_at)은 고객사 조회용. 관리자 목록에 (status, created_at, id), 제작 이력에 (oem_product_id, created_at) WHERE oem_product_id IS NOT NULL 검토 |
| order_files | 주문별 첨부 조회용 (order_id) 우선 검토 |
| deposit_transactions | 기존 account_id 유지. 전체 거래 최신순 (created_at, id), 기간 집계 (occurred_on) 검토. 고객별 반복 SUM은 대상 고객 일괄 집계와 비교 |
| activities | created_at 및 resource_id 존재. 정렬 (created_at, id), 메뉴·작업자별 조회 빈도에 따라 (area, created_at, id) 또는 (actor_user_id, created_at, id) 비교. 깊은 OFFSET과 매 요청 COUNT 비용은 별도 문제 |
| order_events | (order_id, version)과 (created_at, id) 존재. 전일 기준 주문별 최신 이력 집계는 일별 스냅샷과 비교 |
| notification_reads | 사용자·출처·ID 복합 PK 존재. 테이블 전체가 아니라 현재 사용자 읽음 이력 전체를 매번 가져온다. 반환할 알림 ID만 조회 |
| 사진 | 원본과 별개로 썸네일 생성, 접근 권한을 확인한 뒤 서명 URL과 제한된 캐시 정책 사용 |

로컬 PostgreSQL 임시 테이블 20만 행, ORDER 비율 10%, 20건 조회, OFFSET 10000에서 날짜 인덱스로 약 10만 행을 확인했다. 복합 인덱스를 추가해도 같은 실행 계획이었다. 마지막 created_at·id 기준 커서는 약 211행만 확인했다. 운영 속도 예측값은 아니다. 페이지 번호가 필요한 화면은 서버 필터를 먼저 적용하고, 순차 탐색 화면에 커서를 검토한다.
