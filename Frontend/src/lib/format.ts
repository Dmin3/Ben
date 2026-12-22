import type { FormEvent } from 'react'

/** 1,234 처럼 천 단위 콤마 */
export const num = (n: number) => n.toLocaleString('ko-KR')

/** ¥1,234 */
export const yuan = (n: number) => `¥${num(n)}`

/** 1,234.50 처럼 소수 둘째 자리까지 (예치금·정산 금액) */
export const cny = (n: number) => n.toLocaleString('ko-KR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** ₩1,234 */
export const won = (n: number) => `₩${num(Math.round(n))}`

/** +1,234.50 / -1,234.50 (0은 부호 없음) */
export const signed = (n: number) => `${n > 0 ? '+' : ''}${cny(n)}`

/** 2026-03-04T... → 2026.03.04 (한국시간). 날짜만 온 값(2026-03-04)은 UTC 자정이라 한국시간으로도 같은 날 */
export const day = (iso: string) => kstDate(iso).replaceAll('-', '.')

/** 한국시간 날짜 2026-03-04 (date 입력 값). 인자가 없으면 오늘 */
export const kstDate = (d: string | Date = new Date()) => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Asia/Seoul' })

/** 01012345678 → 010-1234-5678. 입력 중인 짧은 번호도 되고 +82는 0으로 바꾼다. 넘치는 숫자는 자르지 않고 남겨 검증에서 걸리게 한다 */
export const formatPhone = (v: string) => {
  const d = v.replace(/\D/g, '').replace(/^820?/, '0')
  const head = d.startsWith('02') ? 2 : 3
  const mid = d.startsWith('010') || d.length > head + 7 ? 4 : 3
  return [d.slice(0, head), d.slice(head, head + mid), d.slice(head + mid)].filter(Boolean).join('-')
}

/** 1234567890 → 123-45-67890. 넘치는 숫자는 자르지 않고 남겨 검증에서 걸리게 한다 */
export const formatBusinessNo = (v: string) => {
  const d = v.replace(/\D/g, '')
  return [d.slice(0, 3), d.slice(3, 5), d.slice(5)].filter(Boolean).join('-')
}

/** 치는 동안 하이픈을 붙이는 input onInput. onChange보다 먼저 불려서 폼은 항상 하이픈 붙은 값을 받는다 */
export const formatOnInput = (format: (v: string) => string) => (e: FormEvent<HTMLInputElement>) => {
  const el = e.currentTarget
  const caret = el.selectionStart ?? el.value.length
  const next = format(el.value)
  // 가운데를 고칠 때 커서가 끝으로 튀지 않게
  const pos = caret === el.value.length ? next.length : format(el.value.slice(0, caret)).length
  el.value = next
  el.setSelectionRange(pos, pos)
}
