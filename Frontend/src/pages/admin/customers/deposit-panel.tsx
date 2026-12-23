import { zodResolver } from '@hookform/resolvers/zod'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { FormDate } from '@/components/form/date-input'
import { FieldError } from '@/components/form/field'
import { Pager } from '@/components/pager'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { getJson, must } from '@/lib/api'
import { cny, day, kstDate, signed } from '@/lib/format'
import { cn, uuid } from '@/lib/utils'
import { useDepositActions, useRequests } from '../deposit/data'
import { depositSchema, reverseSchema, type DepositForm, type ReverseForm } from '../schema'
import { Panel } from '../ui'

// 고객사 예치금 (BE docs/deposit-api.md 운영자). 등록·취소는 승인 요청으로 들어가고 최고관리자가 승인해야 반영된다.
// 잘못 넣은 건은 지우지 않고 취소 거래(반대 금액)를 요청한다

type Tx = { id: string; date: string; description: string; orderId: string | null; amount: string; type: 'in' | 'out'; balance: string; reversalOf: string | null }
const PAGE_SIZE = 10
const p = 'adminPages.customers.depositPanel'

/** 관리자 고객 상세의 예치금 패널: 내역, 입금·사용 등록, 거래 취소 */
export function DepositPanel({ accountId }: { accountId: string }) {
  const { t } = useTranslation()
  const { submit: request, reverse: requestReverse } = useDepositActions()
  const base = `/api/admin/accounts/${accountId}/deposit`
  const [page, setPage] = useState(1)
  const { data, isPending } = useQuery({
    queryKey: ['admin', 'deposit', accountId, page],
    queryFn: () => must(getJson<{ items: Tx[]; total: number }>(`${base}/transactions?period=all&page=${page}&pageSize=${PAGE_SIZE}`)),
    placeholderData: keepPreviousData,
  })
  const rows = data?.items ?? []
  // 이 고객사의 승인 대기 요청. 취소 요청이 걸린 거래는 다시 취소하지 못하게 한다
  const { data: pendingData } = useRequests({ status: 'PENDING', accountId, pageSize: 100 })
  const pending = pendingData?.items ?? []
  const reversed = new Set([...rows.map((r) => r.reversalOf), ...pending.map((r) => r.reversalOf)].filter(Boolean))

  // 등록 폼. requestKey는 성공할 때까지 같은 값을 써서 다시 눌러도 두 번 들어가지 않게 한다
  const form = useForm<DepositForm>({
    resolver: zodResolver(depositSchema),
    defaultValues: { sign: 1, amount: '', description: '', occurredOn: kstDate(), orderCode: '' },
  })
  const { errors, isSubmitting } = form.formState
  const sign = useWatch({ control: form.control, name: 'sign' })
  const [key, setKey] = useState(() => uuid())

  const submit = form.handleSubmit(async (f) => {
    const ok = await request(accountId, {
      amount: f.sign < 0 ? `-${f.amount}` : f.amount,
      description: f.description,
      occurredOn: f.occurredOn,
      ...(f.orderCode ? { orderCode: f.orderCode } : {}),
      requestKey: key,
    })
    if (!ok) return
    toast.success(t(`${p}.added`))
    form.reset({ ...f, amount: '', description: '', orderCode: '' })
    setKey(uuid())
  })

  // 취소 거래
  const [target, setTarget] = useState<Tx | null>(null)
  const reverseForm = useForm<ReverseForm>({ resolver: zodResolver(reverseSchema), defaultValues: { description: '', occurredOn: kstDate() } })
  const reverseErrors = reverseForm.formState.errors
  const [reverseKey, setReverseKey] = useState(() => uuid())
  const reverse = reverseForm.handleSubmit(async (f) => {
    if (!target || !(await requestReverse(accountId, target.id, { ...f, requestKey: reverseKey }))) return
    toast.success(t(`${p}.reversed`))
    setTarget(null)
    reverseForm.reset({ ...f, description: '' })
    setReverseKey(uuid())
  })

  return (
    <Panel title={t(`${p}.title`)}>
      <div className="space-y-3 rounded-xl bg-muted/50 p-3">
        <div className="grid gap-2 sm:grid-cols-[auto_minmax(0,1fr)_150px]">
          <div className="flex">
            {([1, -1] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={sign === s}
                onClick={() => form.setValue('sign', s)}
                className={cn('h-10 border px-3 text-sm font-semibold first:rounded-l-lg last:rounded-r-lg', sign === s ? (s > 0 ? 'bg-primary-soft text-accent-foreground' : 'bg-danger-subtle text-destructive') : 'bg-card text-muted-foreground')}
              >
                {t(`${p}.${s > 0 ? 'in' : 'out'}`)}
              </button>
            ))}
          </div>
          <div className="space-y-1.5">
            <Input className="h-10 text-right tabular-nums" inputMode="decimal" {...form.register('amount')} aria-invalid={!!errors.amount} placeholder="0.00" aria-label={t(`${p}.amount`)} />
            <FieldError error={errors.amount?.message} />
          </div>
          <div className="space-y-1.5">
            <FormDate control={form.control} name="occurredOn" label={t(`${p}.date`)} />
            <FieldError error={errors.occurredOn?.message} />
          </div>
        </div>
        <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_160px_auto]">
          <div className="space-y-1.5">
            <Input className="h-10" maxLength={500} {...form.register('description')} aria-invalid={!!errors.description} placeholder={t(`${p}.textPlaceholder`)} aria-label={t(`${p}.text`)} />
            <FieldError error={errors.description?.message} />
          </div>
          <Input className="h-10" maxLength={100} {...form.register('orderCode')} placeholder={t(`${p}.orderPlaceholder`)} aria-label={t(`${p}.order`)} />
          <Button className="h-10 font-bold" disabled={isSubmitting} onClick={submit}>{t(`${p}.submit`)}</Button>
        </div>
        <p className="text-xs text-muted-foreground">{t(`${p}.hint`)}</p>
      </div>

      {pending.length > 0 && (
        <div className="mt-3 rounded-xl bg-warning-subtle/40 p-3">
          <h3 className="mb-1 text-xs font-semibold text-warning">{t(`${p}.pendingTitle`, { count: pending.length })}</h3>
          <ul className="divide-y divide-divider">
            {pending.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2 text-sm">
                <span className="w-20 text-xs text-muted-foreground tabular-nums">{day(r.occurredOn)}</span>
                <span className="order-first min-w-0 basis-full sm:order-none sm:flex-1">
                  {r.description}
                  {r.reversalOf && <Badge variant="neutral" className="ml-1.5">{t(`${p}.reversal`)}</Badge>}
                  <span className="ml-1.5 text-xs text-muted-foreground">{r.createdByName}</span>
                </span>
                <b className={cn('tabular-nums', Number(r.amount) > 0 ? 'text-primary' : 'text-destructive')}>{signed(Number(r.amount))}</b>
                <Badge variant="warning">{t('adminPages.deposit.states.pending')}</Badge>
              </li>
            ))}
          </ul>
        </div>
      )}

      {rows.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">{t(isPending ? 'adminPages.customers.loading' : 'adminPages.customers.none')}</p>
      ) : (
        <ul className="mt-2 divide-y divide-divider">
          {rows.map((r) => {
            const amt = Number(r.amount)
            return (
              <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-sm">
                <span className="w-20 text-xs text-muted-foreground tabular-nums">{day(r.date)}</span>
                <span className="order-first min-w-0 basis-full sm:order-none sm:flex-1">
                  {r.description}
                  {r.orderId && <span className="ml-1.5 text-xs text-muted-foreground">{r.orderId}</span>}
                  {r.reversalOf && <Badge variant="neutral" className="ml-1.5">{t(`${p}.reversal`)}</Badge>}
                </span>
                <b className={cn('tabular-nums', amt > 0 ? 'text-primary' : 'text-destructive')}>{signed(amt)}</b>
                <span className="ml-auto text-right text-xs sm:ml-0 sm:w-24 text-muted-foreground tabular-nums">{cny(Number(r.balance))}</span>
                {!r.reversalOf && !reversed.has(r.id) ? (
                  <Button size="sm" variant="ghost" className="h-7 px-2 text-xs text-muted-foreground" onClick={() => setTarget(r)}>{t(`${p}.reverse`)}</Button>
                ) : (
                  <span className="hidden w-12 sm:block" />
                )}
              </li>
            )
          })}
        </ul>
      )}
      <Pager page={page} total={data?.total ?? 0} pageSize={PAGE_SIZE} onChange={setPage} className="mt-2" />

      <Dialog open={!!target} onOpenChange={(open) => {
        if (open) return
        setTarget(null)
        reverseForm.clearErrors()
      }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t(`${p}.reverseTitle`)}</DialogTitle>
            <DialogDescription>
              {target && t(`${p}.reverseBody`, { text: target.description, amount: signed(-Number(target.amount)) })}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_150px]">
            <div className="space-y-1.5">
              <Input className="h-10" maxLength={500} {...reverseForm.register('description')} aria-invalid={!!reverseErrors.description} placeholder={t(`${p}.reasonPlaceholder`)} aria-label={t(`${p}.text`)} />
              <FieldError error={reverseErrors.description?.message} />
            </div>
            <div className="space-y-1.5">
              <FormDate control={reverseForm.control} name="occurredOn" label={t(`${p}.date`)} />
              <FieldError error={reverseErrors.occurredOn?.message} />
            </div>
          </div>
          <DialogFooter>
            <DialogClose render={<Button variant="outline" className="h-10 px-4" />}>{t('common.close')}</DialogClose>
            <Button variant="destructive" className="h-10 px-5 font-semibold" disabled={reverseForm.formState.isSubmitting} onClick={reverse}>
              {t(`${p}.reverse`)}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Panel>
  )
}
