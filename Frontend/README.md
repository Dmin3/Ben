# Frontend

ERP Legend 프론트엔드. 로그인 후에만 사용하는 ERP라 SEO가 필요 없어 SSR 없이 SPA(CSR)로 구성한다.
빌드 결과(`dist/`)는 Nginx가 정적 파일로 서빙하고, `/api/*` 요청은 Nginx가 Nest.js로 리버스 프록시한다.

## 요구 사항

- Node.js 24 (`.nvmrc` 참고)

```bash
nvm use 24
npm install
```

## 스크립트

| 명령 | 설명 |
|---|---|
| `npm run dev` | 개발 서버 실행 (http://localhost:5173). `/api` 요청은 `http://localhost:3000`(Nest)으로 프록시 |
| `npm run build` | 타입 검사 후 운영 빌드. 결과물은 `dist/` |
| `npm run preview` | 운영 빌드 결과를 로컬에서 확인 |
| `npm run lint` | oxlint로 코드 검사 |

## 기술 스택

| 패키지 | 역할 |
|---|---|
| React 19 + TypeScript | UI 라이브러리와 타입 시스템 |
| Vite 8 | 개발 서버와 빌드 도구 |
| Tailwind CSS 4 | 스타일. 설정은 `tailwind.config.js` 없이 `src/index.css`의 `@theme`에서 관리 |
| shadcn/ui | 버튼, 뱃지, 카드 등 기본 UI 부품. 코드가 `src/components/ui/`에 복사되는 방식이라 직접 수정 가능 |
| @base-ui/react | shadcn 컴포넌트의 동작(키보드, 포커스, 접근성)을 담당하는 headless UI 라이브러리 |
| class-variance-authority | 컴포넌트 variant(`variant="outline"`, `size="lg"`)를 Tailwind 클래스 묶음으로 매핑 |
| cn | 클래스 이름 병합과 Tailwind 클래스 충돌 정리 (`px-2` + `px-4` → `px-4`) |
| lucide-react | 아이콘 |
| tw-animate-css | 모달, 드롭다운 등장/퇴장 애니메이션 클래스 |
| Pretendard | 기본 폰트 (dynamic subset으로 필요한 글자 묶음만 로드) |
| @tanstack/react-query | 서버 데이터 조회, 캐시, 갱신 |
| react-router | 페이지 라우팅 |
| zustand | 클라이언트 전역 상태. 서버 데이터는 react-query가 담당하므로 꼭 필요한 경우에만 사용 |
| oxlint | 코드 검사 (ESLint 대체) |

## 디렉토리 구조

```
src/
├── main.tsx            # 진입점. react-query, router 연결
├── App.tsx             # (임시) 테마 색상 확인 페이지
├── index.css           # Tailwind, 폰트, 테마 색상
├── components/
│   └── ui/             # shadcn 기본 부품. 업무 로직과 API 호출을 넣지 않는다
└── lib/
    └── utils.ts        # cn 유틸
```

- `@/`는 `src/`를 가리킨다. 예: `import { Button } from '@/components/ui/button'`
- 주문 상태 뱃지처럼 업무를 아는 컴포넌트는 `components/ui/` 밖에 둔다.

## 테마

색상은 홈 화면 시안에서 추출했다. 정의는 `src/index.css`에 있다.

- shadcn 표준 변수(`:root`): `primary`, `background`, `foreground`, `muted-foreground`, `accent`, `destructive`, `border` 등
- 시안 전용 색(`@theme`): `ink`, `warning*`, `danger-*`, `success*`, `subtle-foreground`, `divider` 등
- 사용 예: `bg-primary`, `text-muted-foreground`, `bg-warning-soft text-warning`
- 글자 색(foreground 계열, 상태 글자색)은 이미지에서 추출한 근사값이다. 디자인 원본 값을 받으면 교체한다.

## shadcn 컴포넌트 추가

```bash
npx shadcn@latest add dialog select
```

shadcn은 Base UI 기반이다. 인터넷 예제 대부분은 Radix 기준이라 `asChild` 대신 `render` 속성을 써야 한다.

## 파일·사진 올리기

파일을 고르는 곳은 모두 `components/file-picker.tsx`의 `FilePicker`를 쓴다(끌어다 놓기, 형식·크기·개수 검사 포함). 상품 사진 칸은 `PhotoGrid`, 큰 사진과 작은 사진 목록은 `PhotoGallery`, 누르면 크게 보기는 `PhotoZoom`을 쓴다. `<input type="file">`을 화면에 직접 쓰지 않는다. 예외: 사입 품목의 엑셀 일괄 등록 버튼.

## 입력 검사 규칙

모든 입력 폼은 `react-hook-form` + `zod` 한 가지 방식으로 검사한다.

1. 규칙은 화면 파일이 아니라 `schema.ts`에 둔다. 관리자는 `src/pages/admin/schema.ts` 한 파일, 고객은 화면 폴더마다 `schema.ts`, 함께 쓰는 규칙은 `src/lib/validators.ts`.
2. 에러 메시지는 번역 키로 적는다. 공통은 `validation.*`, 관리자는 `adminPages.validation.*`.
3. 화면은 `useForm({ resolver: zodResolver(스키마) })`로 연결하고, 에러는 `Field` 또는 `FieldError`로 칸 아래에 보여 준다. 관리자 고르기 상자는 `FormPick`, 날짜 칸은 `FormDate`를 쓴다.
4. 값이 비었다고 저장 버튼을 막지 않는다. 누르면 무엇이 빠졌는지 칸 아래에 알려 준다. 버튼은 저장 중이거나 바뀐 내용이 없을 때만 막는다.
5. 확인 창은 `ask()`를 쓴다. 사유는 `reason`으로 받는다.
6. 오더를 다음 단계로 넘기는 조건은 사람이 체크하게 하지 않고, 오더에 저장된 값을 `STAGE_RULES`(단계별 zod 스키마)로 검사한다.

## 나중에 추가할 것

- fetch wrapper (401 시 토큰 갱신 후 재시도)
- 라우트 구조: 고객 `/`, 관리자 `/admin/*`
- AG Grid (대량 데이터 표)
- vite-plugin-pwa (PWA)
