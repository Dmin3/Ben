import { zodResolver } from '@hookform/resolvers/zod'
import { ChevronLeft } from 'lucide-react'
import { useState } from 'react'
import { FormProvider, useForm, type DefaultValues, type Resolver } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { LANGUAGES } from '@/i18n'
import { canEdit, shortCode, useOrder, useOrderActions, type OrderDetail } from '@/lib/orders'
import { BasicInfoSection } from './basic-info-section'
import { OrderSummary } from './order-summary'
import { QuantitySection } from './quantity-section'
import { changedOnly, newOrderSchema, type NewOrderForm } from './schema'
import { ScopeSection } from './scope-section'
import { ShippingSection } from './shipping-section'
import { SpecSection } from './spec-section'

type Props = { order: OrderDetail; admin: boolean; stale: boolean; onReload: () => void; onClose: () => void }

function EditForm({ order, admin, stale, onReload, onClose }: Props) {
  const { t } = useTranslation()
  const { edit } = useOrderActions()
  const d = order.details
  // 발송처를 따로 적은 물류 오더는 그 칸을 고친다
  const source = d.supplier ? 'supplier' : 'factory'
  // 접수 때 쓰던 언어로 저장돼 있어 모든 언어와 견준다
  const isBen = !d[source] || LANGUAGES.some((l) => t('newOrder.factoryBen.name', { lng: l.code }) === d[source])

  const [initial] = useState<DefaultValues<NewOrderForm>>(() => ({
    productName: order.productName,
    category: d.category ?? '',
    dueDate: d.dueDate ?? '',
    internalCode: d.internalCode ?? '',
    files: [],
    memo: d.memo ?? '',
    quantities: d.quantities?.map(({ color, size, qty }) => ({ color, size, qty })) ?? [{ color: '', size: '', qty: NaN }],
    process: d.process,
    inspection: d.inspection ?? '',
    factory: admin ? (d[source] ?? '') : isBen ? 'ben' : d[source],
    shipping: d.shipping as NewOrderForm['shipping'] | undefined,
    destination: d.destination ?? '',
  }))
  // 그대로 둔 칸은 검사하지 않는다 (희망일이 지난 오더도 다른 칸은 고칠 수 있게)
  const resolver = ((values, ctx, options) => zodResolver(newOrderSchema.pick(changedOnly(values, initial)))(values as never, ctx, options as never)) as Resolver<NewOrderForm>
  const form = useForm<NewOrderForm>({ resolver, defaultValues: initial })
  const { isSubmitting } = form.formState

  // resolver가 바뀐 칸만 돌려준다
  const onValid = async (changed: Partial<NewOrderForm>) => {
    const { productName, factory, ...rest } = changed
    if (order.kind === 'logistics' && factory === '') return form.setError('factory', { message: 'validation.required' })
    const details: Record<string, unknown> = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, v === '' ? null : v]))
    if (factory !== undefined) details[source] = !admin && factory === 'ben' ? t('newOrder.factoryBen.name') : factory || null
    if (productName === undefined && !Object.keys(details).length) return void toast.info(t('orderEdit.noChange'))
    if (!(await edit(order, { productName, details }, admin))) return
    // 추가 정보 요청에는 수정과 별개로 답변을 보내야 BEN 차례가 된다
    toast.success(t('orderEdit.saved'), { description: order.status === 'needs_info' ? t('orderEdit.savedReply') : undefined })
    onClose()
  }

  return (
    <FormProvider {...form}>
      <form onSubmit={form.handleSubmit(onValid, () => toast.error(t('newOrder.toast.checkRequired')))} noValidate>
        <header className="mb-5">
          <button type="button" onClick={onClose} className="mb-3 flex w-fit items-center gap-0.5 text-sm text-muted-foreground hover:text-foreground">
            <ChevronLeft className="size-4" />
            {t('orderDetail.title')}
          </button>
          <h1 className="text-[22px] font-bold">
            {t('orderEdit.title')} · {shortCode(order.orderCode)}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">{t(admin ? 'orderEdit.subtitleAdmin' : 'orderEdit.subtitle')}</p>
        </header>

        {stale && !isSubmitting && (
          <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-warning-subtle p-4 text-sm">
            {t('orderEdit.stale')}
            <Button type="button" variant="outline" onClick={onReload}>
              {t('orderEdit.reload')}
            </Button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
          <div className="space-y-4">
            <BasicInfoSection />
            <SpecSection editing />
            <QuantitySection />
            <ScopeSection admin={admin} current={initial.factory} />
            <ShippingSection admin={admin} current={initial.destination} />
          </div>
          <aside className="space-y-3 lg:sticky lg:top-7">
            <OrderSummary />
            <Button type="submit" disabled={isSubmitting || stale} className="h-12 w-full text-[15px] font-semibold">
              {t('orderEdit.save')}
            </Button>
            <Button type="button" variant="outline" className="h-12 w-full text-[15px] font-semibold" onClick={onClose}>
              {t('common.cancel')}
            </Button>
          </aside>
        </div>
      </form>
    </FormProvider>
  )
}

/** 오더 요청 내용 수정. 승인 전은 고객, 승인 후 진행 중은 관리자(admin)가 쓴다 */
export default function EditOrder({ admin = false }: { admin?: boolean }) {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data: latest, isFetchedAfterMount, isError } = useOrder(id, admin)
  // 연 순간의 오더로 폼을 채운다. 뒤에서 다시 읽어도 적던 내용이 지워지지 않게 따로 둔다
  const [opened, setOpened] = useState<OrderDetail>()
  const detail = `${admin ? '/admin' : ''}/orders/${id}`

  if (!opened) {
    if (latest && isFetchedAfterMount) setOpened(latest)
    return isError && !latest ? <Navigate to={detail} replace /> : null
  }
  if (!canEdit(opened, admin)) return <Navigate to={detail} replace />

  // 상세에서 들어왔으면 뒤로 가서 상세가 기록에 두 번 남지 않게 한다
  const close = () => ((window.history.state as { idx?: number } | null)?.idx ? navigate(-1) : navigate(detail, { replace: true }))
  return (
    <EditForm
      key={opened.version}
      order={opened}
      admin={admin}
      stale={!!latest && latest.version !== opened.version}
      onReload={() => setOpened(latest)}
      onClose={close}
    />
  )
}
