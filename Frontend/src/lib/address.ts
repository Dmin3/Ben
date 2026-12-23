// 주소는 BE에 한 줄로 저장한다: "(06236) 서울 강남구 테헤란로 123, 4층". 앞은 검색으로 고른 주소, 쉼표 뒤는 상세 주소
const SEARCHED = /^(\(\d{5}\) [^,]+)(?:, ([\s\S]*))?$/

/** 검색으로 넣은 주소가 아니면(예전에 직접 친 주소, 등록증에서 읽은 주소) 나눌 수 없어 detail이 없다 */
export const splitAddress = (value: string): { base: string; detail?: string } => {
  const m = SEARCHED.exec(value)
  return m ? { base: m[1], detail: m[2] ?? '' } : { base: value }
}
export const joinAddress = (base: string, detail: string) => (detail.trim() ? `${base}, ${detail.trimStart()}` : base)

type Picked = { zonecode: string; roadAddress: string; address: string }
type Postcode = new (o: { oncomplete: (d: Picked) => void; width: number; height: number }) => { open: (o: { left: number; top: number; popupKey: string }) => void }
declare global {
  interface Window {
    kakao?: { Postcode?: Postcode }
  }
}

let loading: Promise<Postcode> | null = null
/** 카카오 우편번호 서비스(키 없음, 무료). 처음 쓸 때 한 번만 불러온다. 안내: https://postcode.map.kakao.com/guide */
export function loadPostcode() {
  loading ??= new Promise<Postcode>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js'
    script.onload = () => (window.kakao?.Postcode ? resolve(window.kakao.Postcode) : reject(new Error('postcode')))
    script.onerror = () => reject(new Error('postcode'))
    document.head.append(script)
  }).catch((e: unknown) => {
    loading = null // 다음에 다시 시도
    throw e
  })
  return loading
}
