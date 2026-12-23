/** BE 응답. 실패면 code에 BE 에러 코드 (예: EMAIL_EXISTS), 네트워크 오류는 'default'. message는 BE의 한국어 문장 (엑셀 줄 번호처럼 코드에 없는 내용용) */
export type ApiResult<T> = { ok: true; data: T } | { ok: false; status: number; code: string; message?: string }

// Access Token은 15분이면 끝난다. 401이면 Refresh Token(쿠키)으로 한 번 갱신하고 다시 보낸다.
// BE는 갱신할 때마다 Refresh Token을 바꾸므로 동시에 여러 요청이 401이어도 갱신은 한 번만 한다
let refreshing: Promise<boolean> | null = null
export function refreshOnce() {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST' })
    .then((res) => res.ok)
    .catch(() => false)
    .finally(() => setTimeout(() => (refreshing = null), 0))
  return refreshing
}

// 로그인·가입·갱신 자체의 401은 갱신할 대상이 아니다 (내 정보 /api/auth/me만 갱신)
const canRefresh = (url: string) => !url.startsWith('/api/auth/') || url.startsWith('/api/auth/me')

async function request<T>(method: string, url: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const send = () =>
      fetch(url, {
        method,
        // FormData(파일 업로드)는 브라우저가 content-type을 붙인다
        headers: body === undefined || body instanceof FormData ? undefined : { 'content-type': 'application/json' },
        body: body === undefined || body instanceof FormData ? body : JSON.stringify(body),
      })
    let res = await send()
    if (res.status === 401 && canRefresh(url) && (await refreshOnce())) res = await send()
    const data = await res.json().catch(() => null)
    if (res.ok) return { ok: true, data: data as T }
    return { ok: false, status: res.status, code: data?.error?.code ?? 'default', message: data?.error?.message }
  } catch {
    return { ok: false, status: 0, code: 'default' }
  }
}

export const getJson = <T>(url: string) => request<T>('GET', url)
export const postJson = <T = unknown>(url: string, body: unknown) => request<T>('POST', url, body)
export const patchJson = <T = unknown>(url: string, body: unknown) => request<T>('PATCH', url, body)
export const putJson = <T = unknown>(url: string, body?: unknown) => request<T>('PUT', url, body)
export const deleteJson = (url: string) => request<null>('DELETE', url)

/** 조회용: 실패면 BE 에러 코드를 message로 던진다 (status는 재시도 판단용) */
export async function must<T>(call: Promise<ApiResult<T>>) {
  const res = await call
  if (!res.ok) throw Object.assign(new Error(res.code), { status: res.status })
  return res.data
}

/** 쪽으로 나뉜 목록을 끝까지 읽는다. 서버에 조건이 없어 화면이 거르는 목록과 선택지용. url에는 쪽 크기까지 적는다 */
export async function getAll<T extends { id: string } | { userId: string }>(url: string): Promise<T[]> {
  const read = (page: number) => must(getJson<{ items: T[]; total: number }>(`${url}&page=${page}`))
  const first = await read(1)
  const pages = first.items.length ? Math.ceil(first.total / first.items.length) : 1
  const rest = await Promise.all(Array.from({ length: pages - 1 }, (_, i) => read(i + 2)))
  // 읽는 사이에 새 줄이 끼면 같은 줄이 두 쪽에 걸쳐 온다
  return [...new Map([first, ...rest].flatMap((p) => p.items).map((x) => ['id' in x ? x.id : x.userId, x])).values()]
}

/** 빈 값(undefined, '')은 빼고 쿼리스트링으로 */
export const qs = (o: Record<string, string | number | undefined>) =>
  new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => [k, String(v)]))
