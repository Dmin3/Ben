// 오더 종류: 생산(OEM) · 사입 · 물류. 종류마다 진행 단계가 다르다 (최종 시안 기준)
export const ORDER_KINDS = ['production', 'purchase', 'logistics'] as const
export type OrderKind = (typeof ORDER_KINDS)[number]

// 인덱스가 서버의 진행 단계 값과 맞아야 한다
export const KIND_STEPS = {
  production: ['sample', 'mass', 'inbound', 'inspection', 'outbound', 'customs', 'delivery'],
  purchase: ['order', 'inbound', 'inspection', 'outbound', 'customs', 'delivery'],
  logistics: ['inbound', 'check', 'outbound', 'customs', 'delivery'],
} as const satisfies Record<OrderKind, readonly string[]>

export const ORDER_STEPS = KIND_STEPS.production
export type OrderStep = (typeof KIND_STEPS)[OrderKind][number]

/** 진행률 %: 지난 단계 수 / 전체 단계 수 */
export const progressOf = (kind: OrderKind, step: number) => Math.round((step / KIND_STEPS[kind].length) * 100)

/** 종류 배지 색 */
export const KIND_BADGE = { production: 'info', purchase: 'success', logistics: 'purple' } as const
