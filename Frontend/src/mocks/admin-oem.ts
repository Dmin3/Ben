// 관리자 제작상품(OEM) 화면용 임시 데이터 (최종 시안 20번). 제작상품 API가 생기면 교체한다.
import type { ProductCategory } from './products'

export type OemProduct = {
  id: string
  customerId: string
  name: string
  category: ProductCategory
  factoryId: string | null
  /** auto: 생산 오더 확인 완료로 자동 등록 / first: 첫 생산 중(손님에게 숨김) / manual: 직접 추가 */
  origin: 'auto' | 'first' | 'manual'
  unitPrice: number | null
  moq: number | null
  moqUnit: 'pcs' | 'ea'
  avgLeadDays: number | null
  /** 실적으로 계산한 평균 납기. 운영자가 고치면 avgLeadDays와 달라진다 */
  autoLeadDays: number | null
  quality: 'A' | 'B' | 'C' | null
  qualityMemo: string
  runs: number
  lastMadeAt: string | null
  visible: boolean
  history: { orderId: string; qty: number; state: string; date: string }[]
}

export const oemProducts: OemProduct[] = [
  { id: 'o1', customerId: 'c1', name: '핸드메이드 코트', category: 'apparel', factoryId: 'f2', origin: 'auto', unitPrice: 200, moq: 300, moqUnit: 'pcs', avgLeadDays: 45, autoLeadDays: 48, quality: 'A', qualityMemo: '', runs: 2, lastMadeAt: '2026.09', visible: true,
    history: [{ orderId: 'BEN-2026-0002', qty: 3000, state: '진행 중 (검품)', date: '2026.09' }, { orderId: 'BEN-2025-0031', qty: 1500, state: '배송 완료 · 납기 48일', date: '2025.11' }] },
  { id: 'o2', customerId: 'c1', name: '25FW 울 블렌드 롱코트', category: 'apparel', factoryId: null, origin: 'first', unitPrice: null, moq: null, moqUnit: 'pcs', avgLeadDays: null, autoLeadDays: null, quality: null, qualityMemo: '', runs: 0, lastMadeAt: null, visible: false, history: [] },
  { id: 'o3', customerId: 'c1', name: '워싱 데님 팬츠', category: 'denim', factoryId: 'f3', origin: 'auto', unitPrice: 90, moq: 300, moqUnit: 'pcs', avgLeadDays: 30, autoLeadDays: 30, quality: 'B', qualityMemo: '', runs: 3, lastMadeAt: '2026.09', visible: true,
    history: [{ orderId: 'BEN-2026-0003', qty: 800, state: '진행 중 (양산)', date: '2026.09' }] },
  { id: 'o4', customerId: 'c2', name: '캔버스 에코백', category: 'bag', factoryId: 'f1', origin: 'manual', unitPrice: 12, moq: 1000, moqUnit: 'ea', avgLeadDays: 20, autoLeadDays: 20, quality: 'A', qualityMemo: '', runs: 1, lastMadeAt: '2026.08', visible: true, history: [] },
  { id: 'o5', customerId: 'c2', name: '코튼 파자마', category: 'apparel', factoryId: 'f4', origin: 'manual', unitPrice: 45, moq: 500, moqUnit: 'pcs', avgLeadDays: 30, autoLeadDays: 30, quality: 'B', qualityMemo: '', runs: 2, lastMadeAt: '2025.09', visible: false, history: [] },
]
