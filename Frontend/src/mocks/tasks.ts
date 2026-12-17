// 업무 화면용 임시 데이터. API 연동 시 교체한다.
import type { OrderStatus } from '@/components/order/order-status-badge'
import type { OrderKind } from '@/components/order/steps'

type TaskBase = {
  id: string
  kind: OrderKind
  /** 제품 사진. 없으면 자리 표시 */
  imageUrl?: string
  productName: string
  quantity: number
  status: OrderStatus
}

/** 견적·일정 확인 중 (공장 배정 전) */
export type ReviewingTask = TaskBase & {
  stage: 'reviewing'
  requestedArrival: string
  receivedAt: string
  manager: string
  replyDays: number
}

/** 생산·배송 진행 중 */
export type ActiveTask = TaskBase & {
  stage: 'active'
  factory: string
  dueDate: string
  /** 현재 진행 단계 인덱스 (KIND_STEPS[kind]) */
  step: number
  delayed: boolean
}

/** 완료 */
export type CompletedTask = TaskBase & {
  stage: 'completed'
  factory: string
  dueDate: string
}

export type Task = ReviewingTask | ActiveTask | CompletedTask

export const tasks: Task[] = [
  {
    stage: 'reviewing',
    kind: 'production',
    id: 'BEN-2026-0006',
    productName: '25FW 울 블렌드 롱코트',
    quantity: 280,
    status: 'reviewing',
    requestedArrival: '2026.12.20',
    receivedAt: '2026.10.11',
    manager: '김민준',
    replyDays: 2,
  },
  {
    stage: 'reviewing',
    kind: 'production',
    id: 'BEN-2026-0004',
    productName: '캔버스 에코백',
    quantity: 1000,
    status: 'quote_pending',
    requestedArrival: '2026.12.10',
    receivedAt: '2026.10.10',
    manager: '정효은',
    replyDays: 2,
  },
  {
    stage: 'reviewing',
    kind: 'production',
    id: 'BEN-2026-0005',
    productName: '토끼 키링',
    quantity: 1000,
    status: 'quote_pending',
    requestedArrival: '2026.12.10',
    receivedAt: '2026.10.10',
    manager: '정효은',
    replyDays: 2,
  },
  {
    stage: 'active',
    kind: 'production',
    id: 'BEN-2026-0001',
    factory: '판위의류',
    productName: '홈웨어',
    quantity: 1000,
    status: 'normal',
    dueDate: '2026.09.25',
    step: 6,
    delayed: false,
  },
  {
    stage: 'active',
    kind: 'production',
    id: 'BEN-2026-0002',
    factory: 'FOC의류',
    productName: '핸드메이드 코트',
    quantity: 3000,
    status: 'normal',
    dueDate: '2026.10.22',
    step: 3,
    delayed: false,
  },
  {
    stage: 'active',
    kind: 'production',
    id: 'BEN-2026-0003',
    factory: '신탕청바지',
    productName: '워싱 데님',
    quantity: 800,
    status: 'delayed',
    dueDate: '2026.11.02',
    step: 1,
    delayed: true,
  },
  {
    stage: 'active',
    kind: 'purchase',
    id: 'BEN-2026-1214',
    factory: '',
    productName: '12월14일 사입오더',
    quantity: 200,
    status: 'normal',
    dueDate: '2026.12.20',
    step: 1,
    delayed: false,
  },
  {
    stage: 'active',
    kind: 'logistics',
    id: 'BEN-2026-1215',
    factory: '',
    productName: '12월15일 물류오더',
    quantity: 0,
    status: 'normal',
    dueDate: '2026.12.21',
    step: 1,
    delayed: false,
  },
  // 완료 탭 확인용
  {
    stage: 'completed',
    kind: 'production',
    id: 'BEN-2025-0031',
    factory: '세진가방',
    productName: '에코백',
    quantity: 500,
    status: 'completed',
    dueDate: '2026.08.30',
  },
]
