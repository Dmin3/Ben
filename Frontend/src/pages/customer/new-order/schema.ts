import { z } from 'zod'

// 에러 메시지는 번역 키. Field 컴포넌트가 화면 언어로 바꿔 보여준다

export const PROCESS_TYPES = ['sample', 'reorder'] as const
export const SHIPPING_METHODS = ['sea', 'air', 'express', 'recommend'] as const

function today() {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

// 길이·수량 상한은 BE 접수 규칙(Backend/src/lib/orders/workflow.ts intake)과 같다
export const newOrderSchema = z.object({
  // 1. 기본 정보
  productName: z.string().trim().min(1, 'validation.productName').max(160, 'validation.max160'),
  category: z.string().min(1, 'validation.category'),
  dueDate: z
    .string()
    .min(1, 'validation.dueDate')
    .refine((v) => new Date(v) >= today(), 'validation.dueDateFuture'),
  internalCode: z.string().trim().max(100, 'validation.max100'),

  // 2. 제품 사양
  files: z.array(z.instanceof(File)).min(1, 'validation.files').max(10, 'validation.filesMax'),
  memo: z.string().max(4000, 'validation.max4000'),

  // 3. 수량
  quantities: z
    .array(
      z.object({
        color: z.string().trim().min(1, 'validation.color').max(160, 'validation.max160'),
        size: z.string().trim().min(1, 'validation.size').max(160, 'validation.max160'),
        qty: z.number({ error: 'validation.qty' }).int('validation.qtyInt').min(1, 'validation.qtyMin').max(1_000_000, 'validation.qtyMax'),
      }),
    )
    .min(1, 'validation.quantities'),

  // 4. 진행 범위
  process: z.enum(PROCESS_TYPES, { error: 'validation.process' }),
  inspection: z.string().max(2000, 'validation.max2000'),
  /** 공장 이름. 'ben'이면 BEN에 맡기기 */
  factory: z.string().trim().max(160, 'validation.max160'),

  // 5. 배송 · 통관
  shipping: z.enum(SHIPPING_METHODS, { error: 'validation.shipping' }),
  /** 관리자도 읽을 수 있게 배송지 id가 아니라 "이름 · 주소" */
  destination: z.string().trim().min(1, 'validation.destination'),
})

export type NewOrderForm = z.infer<typeof newOrderSchema>

/** 오더 수정: 처음 값과 달라진 칸 (newOrderSchema.pick에 넣는다) */
export const changedOnly = (values: Partial<NewOrderForm>, initial: object) =>
  Object.fromEntries(
    Object.entries(values)
      .filter(([k, v]) => JSON.stringify(v) !== JSON.stringify((initial as Record<string, unknown>)[k]))
      .map(([k]) => [k, true]),
  ) as { [K in keyof NewOrderForm]?: true }
