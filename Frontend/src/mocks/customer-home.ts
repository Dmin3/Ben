// 고객 홈 화면용 임시 데이터. API 연동 시 교체한다.
import type { OrderStatus } from '@/components/order/order-status-badge'
import type { OrderKind } from '@/components/order/steps'

export type TodoItem = {
  id: string
  type: 'qc' | 'deposit' | 'delay'
  orderId: string
  title: string
  meta: string
}

export const todos: TodoItem[] = [
  {
    id: 't1',
    type: 'qc',
    orderId: 'BEN-2026-0002',
    title: '핸드메이드 코트 QC 이미지를 확인해 주세요',
    meta: 'BEN-2026-0002 · 검품 단계 · 2시간 전 등록',
  },
  {
    id: 't2',
    type: 'deposit',
    orderId: 'BEN-2026-0002',
    title: '잔금 차감을 위해 ¥40,000 충전이 필요해요',
    meta: 'BEN-2026-0002 · 출고 전까지',
  },
  {
    id: 't3',
    type: 'delay',
    orderId: 'BEN-2026-0003',
    title: '워싱 데님 생산이 6일 지연되고 있어요',
    meta: 'BEN-2026-0003 · 변경 납기 확인 필요',
  },
]

export type OrderFilter = 'quote_pending' | 'inbound_pending' | 'needs_check' | 'in_progress' | 'shipping'

export type Order = {
  id: string
  kind: OrderKind
  name: string
  /** 생산: 공장 · 수량 / 사입: 총 수량 / 물류: 없음 */
  meta: string
  /** 진행 단계 인덱스 (KIND_STEPS[kind]). null이면 견적 단계 */
  step: number | null
  delayed: boolean
  dueDate: string | null
  status: OrderStatus
  /** 견적 단계: 회신 예정 영업일 수 */
  replyDays?: number
  /** 상태 칩 분류 */
  filters: OrderFilter[]
}

export const orders: Order[] = [
  { id: 'BEN-2026-0002', kind: 'production', name: '핸드메이드 코트', meta: 'FOC의류 · 3,000장', step: 3, delayed: false, dueDate: '2026.10.22', status: 'needs_check', filters: ['needs_check'] },
  { id: 'BEN-2026-1214', kind: 'purchase', name: '12월14일 사입오더', meta: '총 수량 200장', step: 1, delayed: false, dueDate: '2026.12.20', status: 'normal', filters: ['in_progress'] },
  { id: 'BEN-2026-1215', kind: 'logistics', name: '12월15일 물류오더', meta: '', step: 1, delayed: false, dueDate: '2026.12.21', status: 'normal', filters: ['in_progress'] },
  { id: 'BEN-2026-0003', kind: 'production', name: '워싱 데님', meta: '신탕청바지 · 800장', step: 1, delayed: true, dueDate: '2026.11.02', status: 'delayed', filters: ['needs_check'] },
  { id: 'BEN-2026-0001', kind: 'production', name: '홈웨어', meta: '판위의류 · 1,000장', step: 6, delayed: false, dueDate: '2026.09.25', status: 'shipping', filters: ['shipping'] },
  { id: 'BEN-2026-0004', kind: 'production', name: '에코백', meta: '', step: null, delayed: false, dueDate: null, status: 'quote_pending', replyDays: 2, filters: ['quote_pending'] },
]
