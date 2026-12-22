import { openPdf } from './pdf'

/** 사업자등록증 PDF에서 읽은 값. 못 읽은 칸은 없다 */
export type CertificateFields = { ceo?: string; businessType?: string; address?: string }

/** PDF 글자 조각 하나 (x는 왼쪽, y는 아래에서부터의 거리) */
export type TextPiece = { str: string; x: number; y: number; width: number; height: number }

// 등록증은 "성 명", "사 업 장 소 재 지"처럼 글자 사이가 벌어져 있다
const spaced = (s: string) => [...s].join('\\s*')
const labeled = (...names: string[]) => new RegExp(`(?:^|\\s)(?:${names.map(spaced).join('|')})\\s*(?:\\([^)]*\\))?\\s*[::]\\s*(.*)$`)

const CEO = labeled('대표자', '성명')
const ADDRESS = labeled('사업장소재지')
const AFTER_CEO = new RegExp(`\\s*(?:${['생년월일', '주민등록번호', '법인등록번호'].map(spaced).join('|')}).*$`)
const AFTER_ADDRESS = new RegExp(`[::]|${spaced('본점소재지')}|${spaced('사업의종류')}`)
const TYPES = new RegExp(spaced('사업의종류'))
const AFTER_TYPES = new RegExp(['발급사유', '교부사유', '공동사업자', '사업자단위', '전자세금계산서'].map(spaced).join('|'))

const clean = (s: string) => s.replace(/\s+/g, ' ').trim()

/** 같은 줄 조각을 왼쪽부터 붙인다. 사이가 벌어진 곳만 띄어 쓴다 */
function joinPieces(pieces: TextPiece[]) {
  let out = ''
  let end = -Infinity
  for (const p of pieces) {
    out += (out && p.x - end > p.height * 0.2 ? ' ' : '') + p.str
    end = p.x + p.width
  }
  return clean(out)
}

function toLines(pieces: TextPiece[]) {
  const lines: TextPiece[][] = []
  for (const p of pieces.filter((v) => v.str.trim()).sort((a, b) => b.y - a.y)) {
    const line = lines.at(-1)
    if (line && line[0].y - p.y < p.height * 0.5) line.push(p)
    else lines.push([p])
  }
  return lines.map((line) => line.sort((a, b) => a.x - b.x))
}

/** 업태와 종목은 두 칸짜리 표라, "종목" 글자의 x 위치를 기준으로 왼쪽과 오른쪽으로 나눈다 */
function readTypes(lines: TextPiece[][]) {
  const start = lines.findIndex((l) => TYPES.test(joinPieces(l)))
  if (start < 0) return undefined
  const length = lines.slice(start).findIndex((l) => AFTER_TYPES.test(joinPieces(l)))
  const rows = lines.slice(start, length < 0 ? start + 1 : start + length)
  const split = rows[0].find((p, i) => /^\s*종\s*목/.test(p.str) || (p.str.trim() === '종' && rows[0][i + 1]?.str.trim() === '목'))?.x
  const kinds: string[] = []
  const items: string[] = []
  for (const row of rows) {
    const text = joinPieces(row)
    // 한 줄이 통째로 한 조각이면 위치로 나눌 수 없어 글자로 나눈다
    const [left, right] =
      split === undefined ? text.split(/종\s*목/) : [joinPieces(row.filter((p) => p.x < split - 1)), joinPieces(row.filter((p) => p.x >= split - 1))]
    kinds.push(clean((left ?? '').replace(TYPES, '').replace(/\s*\[\s*$/, '').replace(/^[\s::[\]]*(?:업\s*태)?[\s::[\]]*/, '')))
    items.push(clean((right ?? '').replace(/^[\s::[\]]*(?:종\s*목)?[\s::[\]]*/, '')))
  }
  const list = (v: string[]) => [...new Set(v.filter(Boolean))].join(', ')
  return [list(kinds), list(items)].filter(Boolean).join(' · ') || undefined
}

/** 글자 조각에서 대표자, 업태·종목, 사업장 주소를 찾는다 (개인·법인 사업자등록증) */
export function parseCertificate(pieces: TextPiece[]): CertificateFields {
  const lines = toLines(pieces)
  const texts = lines.map(joinPieces)
  const out: CertificateFields = {}

  const ceo = texts.map((s) => CEO.exec(s)?.[1].replace(AFTER_CEO, '')).find(Boolean)
  if (ceo) out.ceo = clean(ceo)

  const at = texts.findIndex((s) => ADDRESS.test(s))
  if (at >= 0) {
    // 긴 주소는 다음 줄로 이어진다
    const rest = texts.slice(at + 1)
    const stop = rest.findIndex((s) => AFTER_ADDRESS.test(s))
    const address = clean([ADDRESS.exec(texts[at])![1], ...rest.slice(0, Math.max(stop, 0))].join(' '))
    if (address) out.address = address
  }

  const businessType = readTypes(lines)
  if (businessType) out.businessType = businessType.slice(0, 160) // BE 한도
  return out
}

/** 글자가 들어 있는 PDF만 읽는다. 스캔본이거나 열 수 없으면 빈 값. 파일은 브라우저 밖으로 나가지 않는다 */
export async function readCertificate(file: File): Promise<CertificateFields> {
  try {
    const task = await openPdf(await file.arrayBuffer())
    try {
      const { items } = await (await (await task.promise).getPage(1)).getTextContent()
      return parseCertificate(
        items.flatMap((i) => ('str' in i ? [{ str: i.str, x: i.transform[4], y: i.transform[5], width: i.width, height: i.height }] : [])),
      )
    } finally {
      await task.destroy()
    }
  } catch {
    return {}
  }
}
