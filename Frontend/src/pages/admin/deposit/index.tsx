import { zodResolver } from '@hookform/resolvers/zod'
import { Download, Search } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { FilterChips } from '@/components/filter-chips'
import { DateInput, FormDate } from '@/components/form/date-input'
import { Field } from '@/components/form/field'
import { Pager } from '@/components/pager'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { downloadCsv } from '@/lib/csv'
import { cny, day, kstDate, signed } from '@/lib/format'
import { useDebounced, useErrorToast } from '@/lib/hooks'
import { cn, uuid } from '@/lib/utils'
import { useCustomerList } from '../customers/data'
import { depositEntrySchema, type DepositEntryForm } from '../schema'
import { panel, td, th } from '../styles'
import { FormPick, PageHead, Panel, Pick, Stat } from '../ui'
import { allLedger, allRequests, PAGE_SIZE, useDepositActions, useDepositSummary, useLedger, useRequests, type DepositRequest, type LedgerRow } from './data'

const TABS = ['all', 'in', 'use', 'pending', 'rejected'] as const
type Tab = (typeof TABS)[number]
const p = 'adminPages.deposit'

/** 예치금 등록: 저장하면 최고관리자 승인 대기로 들어간다 (최고관리자 본인 등록도 같다) */
function EntryForm() {
  const { t } = useTranslation()
  const f = `${p}.form`
  const { submit } = useDepositActions()
  const customers = useCustomerList().filter((c) => c.active)
  const { register, control, setValue, getValues, reset, handleSubmit, formState: { errors, isSubmitting } } = useForm<DepositEntryForm>({
    resolver: zodResolver(depositEntrySchema),
    defaultValues: { accountId: '', sign: 1, amount: '', description: '', occurredOn: kstDate(), orderCode: '' },
  })
  const [customerId, sign, amount] = useWatch({ control, name: ['accountId', 'sign', 'amount'] })
  // 성공할 때까지 같은 값을 써서 다시 눌러도 두 번 들어가지 않게 한다
  const [key, setKey] = useState(uuid)
  const customer = customers.find((c) => c.id === customerId)
  const signedValue = sign * Number(amount.replaceAll(',', '') || 0)

  const clear = () => reset({ ...getValues(), accountId: '', amount: '', description: '', orderCode: '' })
  const save = handleSubmit(async (v) => {
    const ok = await submit(v.accountId, {
      amount: v.sign < 0 ? `-${v.amount}` : v.amount,
      description: v.description,
      occurredOn: v.occurredOn,
      ...(v.orderCode ? { orderCode: v.orderCode } : {}),
      requestKey: key,
    })
    if (!ok) return
    toast.success(t(`${f}.submitted`))
    clear()
    setKey(uuid())
  })

  return (
    <Panel title={t(`${f}.title`)}>
      <p className="-mt-3 mb-4 text-xs text-muted-foreground">{t(`${f}.desc`)}</p>
      <div className="grid items-start gap-3 lg:grid-cols-[1.3fr_2fr_1.3fr_1fr_1fr_auto]">
        <Field label={t(`${f}.customer`)} error={errors.accountId?.message}>
          <FormPick
            control={control}
            name="accountId"
            label={t(`${f}.customer`)}
            placeholder={t(`${p}.pickCustomer`)}
            options={customers.map((c) => ({ value: c.id, label: `${c.name} (${c.code})` }))}
          />
        </Field>
        <Field label={t(`${f}.text`)} htmlFor="d-text" error={errors.description?.message}>
          <Input id="d-text" className="h-10" maxLength={500} {...register('description')} aria-invalid={!!errors.description} placeholder={t(`${f}.textPlaceholder`)} />
        </Field>
        <Field label={t(`${f}.amount`)} htmlFor="d-amount" error={errors.amount?.message}>
          <div className="flex">
            {([1, -1] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={sign === s}
                aria-label={t(`${f}.${s > 0 ? 'plus' : 'minus'}`)}
                onClick={() => setValue('sign', s)}
                className={cn('h-10 w-9 border text-base font-bold first:rounded-l-lg', sign === s ? (s > 0 ? 'bg-primary-soft text-accent-foreground' : 'bg-danger-subtle text-destructive') : 'text-muted-foreground')}
              >
                {s > 0 ? '+' : '−'}
              </button>
            ))}
            <Input id="d-amount" className="h-10 rounded-l-none text-right tabular-nums" inputMode="decimal" {...register('amount')} aria-invalid={!!errors.amount} placeholder="0.00" />
          </div>
        </Field>
        <Field label={t(`${f}.order`)} htmlFor="d-order" error={errors.orderCode?.message}>
          <Input id="d-order" className="h-10" maxLength={100} {...register('orderCode')} placeholder={t(`${f}.orderPlaceholder`)} />
        </Field>
        <Field label={t(`${f}.date`)} htmlFor="d-date" error={errors.occurredOn?.message}>
          <FormDate id="d-date" control={control} name="occurredOn" label={t(`${f}.date`)} />
        </Field>
        <div className="flex gap-2 lg:pt-[22px]">
          <Button variant="outline" className="h-10" onClick={clear}>{t('adminPages.cancel')}</Button>
          <Button className="h-10 px-5 font-bold" disabled={isSubmitting} onClick={save}>{t(`${f}.submit`)}</Button>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap justify-between gap-2 rounded-lg bg-muted/60 px-4 py-2.5 text-xs text-muted-foreground">
        <span>{t(`${f}.flow`)}</span>
        {customer && signedValue !== 0 && !Number.isNaN(signedValue) && (
          <span>{t(`${f}.preview`, { customer: customer.name, now: cny(Number(customer.balance)), after: cny(Number(customer.balance) + signedValue) })}</span>
        )}
      </div>
    </Panel>
  )
}

/** 표 한 줄. 원장(승인 완료)과 요청(대기·반려)을 같은 모양으로 그린다 */
type Row = { id: string; customer: string; text: string; orderCode: string | null; reversal: boolean; amount: number; date: string; by: string; state: 'approved' | 'pending' | 'rejected'; note: string | null }
const fromLedger = (r: LedgerRow): Row => ({ id: r.id, customer: r.customerName, text: r.description, orderCode: r.orderCode, reversal: !!r.reversalOf, amount: Number(r.amount), date: r.occurredOn, by: '-', state: 'approved', note: null })
const fromRequest = (r: DepositRequest): Row => ({
  id: r.id,
  customer: r.customerName,
  text: r.description,
  orderCode: r.orderCode,
  reversal: !!r.reversalOf,
  amount: Number(r.amount),
  date: r.occurredOn,
  by: r.createdByName,
  state: r.status === 'REJECTED' ? 'rejected' : 'pending',
  note: r.status === 'REJECTED' ? r.reviewReason : r.projectedBalance,
})
const STATE_BADGE = { pending: 'warning', approved: 'success', rejected: 'danger' } as const

/** 예치금 사용내역: 전체 고객사의 승인된 입금·사용 원장과 승인 대기·반려 요청 */
export default function AdminDeposit() {
  const { t } = useTranslation()
  // 탭은 주소(?tab=)에 둔다. 알림에서 반려 탭으로 바로 들어올 수 있게
  const [params, setParams] = useSearchParams()
  const tab = TABS.find((v) => v === params.get('tab')) ?? 'all'
  const [query, setQuery] = useState('')
  const [customerId, setCustomerId] = useState<string | null>(null)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const customers = useCustomerList()
  const { data: summary } = useDepositSummary()

  // 검색은 입력을 멈추고 0.3초 뒤에 서버로
  const q = useDebounced(query.trim())

  const isRequest = tab === 'pending' || tab === 'rejected'
  const accountId = customerId && customerId !== 'all' ? customerId : undefined
  const filter = { accountId, q, from: from || undefined, to: to || undefined, page }
  const ledgerFilter = { type: tab === 'in' ? 'in' : tab === 'use' ? 'out' : 'all', ...filter } as const
  const requestFilter = { status: tab === 'rejected' ? 'REJECTED' : 'PENDING', ...filter } as const
  const ledger = useLedger(ledgerFilter, !isRequest)
  const requests = useRequests(requestFilter, isRequest)
  const active = isRequest ? requests : ledger
  const rows: Row[] = isRequest ? (requests.data?.items ?? []).map(fromRequest) : (ledger.data?.items ?? []).map(fromLedger)
  const pick = (v: Tab) => {
    setParams(v === 'all' ? {} : { tab: v }, { replace: true })
    setPage(1)
  }
  const tabs = TABS.map((v) => ({ value: v, label: t(`${p}.tabs.${v}`), count: v === 'pending' ? summary?.pending.count : undefined }))
  const cols = (['customer', 'text', 'amount', 'date', 'by', 'state'] as const).filter((c) => isRequest || c !== 'by')

  // 고른 탭·고객사·검색·기간에 맞는 내역 전부. 기간을 비우면 처음부터 끝까지
  // ponytail: 100건씩 나눠 읽어 화면에서 CSV로 만든다. BE가 .xlsx를 주면 download()로 바꾼다
  const [exporting, setExporting] = useState(false)
  const toastError = useErrorToast(`${p}.errors`)
  const exportCsv = async () => {
    setExporting(true)
    const all = await (isRequest ? allRequests(requestFilter).then((l) => l.map(fromRequest)) : allLedger(ledgerFilter).then((l) => l.map(fromLedger))).catch((e: Error) => toastError(e.message))
    setExporting(false)
    if (!all) return
    const head = cols.map((c) => t(`${p}.cols.${c}`))
    downloadCsv('deposit.csv', [head, ...all.map((r) => [r.customer, r.text, r.amount, r.date, ...(isRequest ? [r.by] : []), t(`${p}.states.${r.state}`)])])
  }

  return (
    <div className="space-y-4">
      <PageHead title={t(`${p}.title`)} desc={t(`${p}.desc`)} />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label={t(`${p}.kpi.total`)} value={cny(Number(summary?.balance ?? 0))} unit={t('adminPages.yuanUnit')} tone={Number(summary?.balance) < 0 ? 'danger' : 'default'} note={t(`${p}.kpi.totalNote`)} />
        <Stat label={t(`${p}.kpi.monthIn`)} value={signed(Number(summary?.monthIn ?? 0))} unit={t('adminPages.yuanUnit')} tone="primary" note={t(`${p}.kpi.monthNote`)} />
        <Stat label={t(`${p}.kpi.monthUse`)} value={signed(-Number(summary?.monthUsed ?? 0))} unit={t('adminPages.yuanUnit')} note={t(`${p}.kpi.monthNote`)} />
        <Link to="/admin/deposit/approvals" className="block">
          <Stat
            label={t(`${p}.kpi.pending`)}
            value={summary?.pending.count ?? 0}
            unit={t('adminPages.caseUnit')}
            tone="warning"
            highlight="warning"
            noteTone="warning"
            note={t(`${p}.kpi.pendingNote`, { amount: signed(Number(summary?.pending.amount ?? 0)) })}
          />
        </Link>
      </div>

      <EntryForm />

      <FilterChips options={tabs} value={tab} onChange={pick} />

      <section className={cn(panel, 'overflow-hidden')}>
        <div className="flex flex-wrap items-center gap-2 p-4">
          <div className="relative w-full sm:w-72">
            <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }} placeholder={t(`${p}.searchPlaceholder`)} aria-label={t('adminPages.search')} className="h-10 pl-9" />
          </div>
          <Pick
            className="w-44"
            label={t(`${p}.allCustomers`)}
            value={customerId}
            onChange={(v) => {
              setCustomerId(v)
              setPage(1)
            }}
            placeholder={t(`${p}.allCustomers`)}
            options={[{ value: 'all', label: t(`${p}.allCustomers`) }, ...customers.map((c) => ({ value: c.id, label: c.name }))]}
          />
          <div className="flex w-full items-center gap-2 text-muted-foreground sm:w-auto">
            <DateInput className="flex-1 sm:w-36 sm:flex-none" label={t(`${p}.from`)} placeholder={t(`${p}.from`)} value={from} max={to} onChange={(v) => {
              setFrom(v)
              setPage(1)
            }} clearable />
            ~
            <DateInput className="flex-1 sm:w-36 sm:flex-none" label={t(`${p}.to`)} placeholder={t(`${p}.to`)} value={to} min={from} onChange={(v) => {
              setTo(v)
              setPage(1)
            }} clearable />
          </div>
          <Button variant="outline" className="ml-auto h-10" disabled={!rows.length || exporting} onClick={exportCsv}><Download /> {t(`${p}.excel`)}</Button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px]">
            <thead>
              <tr className="border-y bg-muted/40">
                {cols.map((c) => (
                  <th key={c} className={cn(th, c === 'amount' && 'text-right')}>{t(`${p}.cols.${c}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={cols.length} className="py-14 text-center text-sm text-muted-foreground">
                    {t(active.isPending ? `${p}.loading` : active.isError ? `${p}.loadError` : `${p}.empty`)}
                  </td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.id} className={cn('border-b border-divider', r.state === 'pending' && 'bg-warning-subtle/40', r.state === 'rejected' && 'opacity-70')}>
                  <td className={cn(td, 'font-semibold')}>{r.customer}</td>
                  <td className={cn(td, 'whitespace-normal')}>
                    <Badge variant={r.amount > 0 ? 'info' : 'danger'} className="mr-2">{t(`${p}.types.${r.amount > 0 ? 'in' : 'use'}`)}</Badge>
                    {r.text}
                    {r.orderCode && <span className="ml-1.5 text-xs text-muted-foreground">{r.orderCode}</span>}
                    {r.reversal && <Badge variant="neutral" className="ml-1.5">{t(`${p}.reversal`)}</Badge>}
                  </td>
                  <td className={cn(td, 'text-right font-bold tabular-nums', r.amount > 0 ? 'text-primary' : 'text-destructive')}>
                    {signed(r.amount)} {t('adminPages.yuanUnit')}
                  </td>
                  <td className={cn(td, 'tabular-nums')}>{day(r.date)}</td>
                  {isRequest && <td className={td}>{r.by}</td>}
                  <td className={td}>
                    <Badge variant={STATE_BADGE[r.state]}>{t(`${p}.states.${r.state}`)}</Badge>
                    {r.note && (
                      <div className="mt-0.5 max-w-60 truncate text-[11px] text-muted-foreground" title={r.note}>
                        {r.state === 'pending' ? t(`${p}.afterApproval`, { amount: cny(Number(r.note)) }) : r.note}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Pager page={page} total={active.data?.total ?? 0} pageSize={PAGE_SIZE} onChange={setPage} className="border-t p-3" />
        <div className="border-t px-4 py-3 text-xs text-muted-foreground">{t(`${p}.footer`)}</div>
      </section>
    </div>
  )
}
