import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import { getJson, must, qs } from './api'
import { day, num, yuan } from './format'
import type { OrderStep } from '@/components/order/steps'
import { shortCode, type WorkflowStatus } from './orders'

/** 제작상품(OEM). 고객 응답에는 quality·qualityMemo가 없고, factoryId는 거래 중인 공장일 때만 온다 */
export type OemProduct = {
  id: string
  accountId: string
  name: string
  category: string
  factoryId?: string | null
  /** first: 첫 양산 승인 때 자동 생성 / manual: 관리자가 직접 추가 */
  origin: 'first' | 'manual'
  unitPrice: string | null
  moq: number | null
  moqUnit: 'pcs' | 'ea'
  avgLeadDays: number | null
  quality?: 'A' | 'B' | 'C' | null
  qualityMemo?: string | null
  visible: boolean
  createdAt: string
  images: { id: string; name: string }[]
  /** 연결된 오더, 최신순 */
  history: { id: string; orderCode: string; stage: OrderStep; status: WorkflowStatus; createdAt: string; updatedAt: string }[]
  /** 배송 완료된 오더 수와 그 마지막 날짜 */
  runs: number
  lastMadeAt: string | null
}

export const OEM_KEY = ['oem'] as const
const base = (admin: boolean) => `/api/${admin ? 'admin/' : ''}oem/products`

export type OemSort = 'recent' | 'runs' | 'priceLow'
type OemQuery = { accountId?: string; factoryId?: string; origin?: OemProduct['origin']; category?: string; q?: string; sort?: OemSort | 'customer'; page?: number; pageSize: number }

/** 제작상품 한 쪽. sort가 없으면 등록한 순서(최신부터), customer는 고객사 이름순(관리자만). categoryCounts: 고른 분류만 빼고 같은 조건으로 센 개수 (0개인 분류는 빠져 있다) */
export const useOemProducts = (query: OemQuery, admin = false) =>
  useQuery({
    queryKey: [...OEM_KEY, admin ? 'admin' : 'mine', 'list', query],
    queryFn: () => must(getJson<{ items: OemProduct[]; total: number; categoryCounts: Record<string, number> }>(`${base(admin)}?${qs(query)}`)),
    placeholderData: keepPreviousData,
  })

export const useOemProduct = (id: string | null | undefined, admin = false) =>
  useQuery({
    queryKey: [...OEM_KEY, admin ? 'admin' : 'mine', id],
    queryFn: () => must(getJson<OemProduct>(`${base(admin)}/${id}`)),
    enabled: !!id,
    retry: (count, error) => ![400, 404].includes((error as Error & { status?: number }).status ?? 0) && count < 2,
  })

export const photoUrl = (productId: string, fileId: string, admin = false) => `${base(admin)}/${productId}/photos/${fileId}`
export const photoUploadUrl = (productId: string) => `${base(true)}/${productId}/photos`

/** 제작 이력의 오더 상태를 고객 배지로 */
export const HISTORY_BADGE = { pending: 'reviewing', needs_info: 'needs_check', active: 'normal', completed: 'completed', rejected: 'rejected' } as const

/** 최근 제작일 | 마지막 오더 번호 */
export function lastMadeText(p: OemProduct, t: TFunction) {
  const date = p.lastMadeAt ? t('products.lastMade', { date: day(p.lastMadeAt) }) : t('products.notMadeYet')
  return p.history[0] ? `${date} | ${shortCode(p.history[0].orderCode)}` : date
}

export function specsOf(p: OemProduct, t: TFunction) {
  return {
    unitPrice: p.unitPrice === null ? '-' : yuan(Number(p.unitPrice)),
    moq: p.moq === null ? '-' : t(p.moqUnit === 'pcs' ? 'units.pcs' : 'units.ea', { qty: num(p.moq) }),
    avgLead: p.avgLeadDays === null ? '-' : t('units.days', { count: p.avgLeadDays }),
    runs: t('units.times', { count: p.runs }),
  }
}
