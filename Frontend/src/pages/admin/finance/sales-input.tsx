import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { FieldError } from '@/components/form/field'
import { ask } from '@/components/ui/ask'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { download } from '@/lib/download'
import { won } from '@/lib/format'
import { cn } from '@/lib/utils'
import { salesSchema } from '../schema'
import { panel } from '../styles'
import { PageHead } from '../ui'
import {
  SALES_PARTS,
  exportUrl,
  decodeSales,
  emptySales,
  encodeSales,
  nextMonth,
  salesTotalKrw,
  thisMonth,
  toKrw,
  useFinanceActions,
  useFinanceList,
  type FinanceDoc,
  type SalesData,
  type SalesForm,
  type SalesPart,
  type SalesRow,
} from './data'
import { NumberInput } from './number-input'

const p = 'adminPages.sales'

/** 한 달 매출 입력표. 저장된 달이면 그 값, 새 달이면 빈 값(환율만 전월 값)으로 시작 */
function Sheet({ month, doc, prev }: { month: string; doc?: FinanceDoc<SalesData>; prev?: FinanceDoc<SalesData> }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { save, confirm, reopen } = useFinanceActions('sales')
  const { control, setValue, handleSubmit, formState: { errors, isSubmitted } } = useForm<SalesForm>({
    resolver: zodResolver(salesSchema),
    defaultValues: doc ? decodeSales(doc.data) : emptySales(prev ? decodeSales(prev.data).rate : 0),
  })
  const f = useWatch({ control }) as SalesForm
  const [busy, setBusy] = useState(false)
  const readOnly = doc?.status === 'CONFIRMED'
  const [year, m] = month.split('-').map(Number)
  const krw = (key: SalesPart, v: number) => toKrw(key, v, f.rate)
  // 원화는 1원 단위
  const set = (key: SalesPart, field: keyof SalesRow, currency: 'KRW' | 'CNY') => (v: number) => setValue(`rows.${key}.${field}`, currency === 'KRW' ? Math.round(v) : v)

  const store = (then: 'stay' | 'leave' | 'confirm') => handleSubmit(async (v) => {
    let reason = ''
    if (then === 'confirm') {
      const answer = await ask({
        title: t(`${p}.form.confirmPrompt`, { month: m }),
        desc: t('adminPages.capital.confirmDesc'),
        ok: t(`${p}.form.confirm`),
        reason: { label: t('adminPages.capital.confirmReasonLabel'), required: true, initial: t('adminPages.capital.confirmReason') },
      })
      if (answer === null) return
      reason = answer
    }
    setBusy(true)
    const saved = await save(month, doc?.revision ?? 0, encodeSales(v, (key) => t(`${p}.parts.${key}`)))
    setBusy(false)
    if (!saved || saved === true) return
    if (then === 'confirm') {
      if (await confirm(month, saved.revision, reason)) toast.success(t(`${p}.form.confirmed`, { month: m }))
      return
    }
    toast.success(t(then === 'leave' ? 'adminPages.saved' : 'adminPages.draftSaved'))
    if (then === 'leave') navigate('/admin/finance/sales')
  })
  const unlock = async () => {
    const reason = await ask({
      title: t('adminPages.capital.reopenPrompt', { month: m }),
      desc: t('adminPages.capital.reopenDesc'),
      ok: t('adminPages.capital.reopen'),
      reason: { label: t('adminPages.capital.reopenReasonLabel'), required: true },
    })
    if (reason === null || !doc) return
    if (await reopen(month, doc.revision, reason)) toast.success(t('adminPages.capital.reopened'))
  }

  const cell = 'h-10 text-right tabular-nums'
  return (
    <div>
      <PageHead
        back={{ to: '/admin/finance/sales', label: t(`${p}.form.back`) }}
        title={t(`${p}.form.title`, { year, month: m })}
        desc={t(readOnly ? `${p}.form.lockedDesc` : `${p}.form.desc`)}
        actions={
          <>
            {doc && <Button variant="outline" onClick={() => download(exportUrl('sales', month))}>{t('adminPages.finance.csv')}</Button>}
            {readOnly ? (
              <Button variant="outline" onClick={unlock}>{t('adminPages.capital.reopen')}</Button>
            ) : (
              <>
                <Button variant="outline" disabled={busy} onClick={store('stay')}>{t('adminPages.saveDraft')}</Button>
                <Button variant="outline" disabled={busy} onClick={store('confirm')}>{t(`${p}.form.confirm`)}</Button>
                <Button className="px-5 font-bold" disabled={busy} onClick={store('leave')}>{t('adminPages.save')}</Button>
              </>
            )}
          </>
        }
      />

      <section className={cn(panel, 'space-y-4 p-5')}>
        <div className="flex max-w-lg items-center justify-between rounded-xl bg-warning-subtle/60 px-4 py-3 ring-1 ring-warning/30">
          <span className="text-sm">
            {t(`${p}.form.rate`, { month: m })} <span className="text-xs text-muted-foreground">{t(`${p}.form.rateHint`)}</span>
          </span>
          <NumberInput value={f.rate} readOnly={readOnly} onChange={(v) => setValue('rate', v, { shouldValidate: isSubmitted })} aria-invalid={!!errors.rate} aria-label={t(`${p}.form.rate`, { month: m })} className="h-10 w-28 text-right font-bold tabular-nums" />
        </div>

        <FieldError error={errors.rate?.message} className="-mt-2 max-w-lg text-right" />

        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-sm">
            <thead className="bg-muted/40 text-xs text-muted-foreground">
              <tr>
                {(['part', 'currency', 'cbm', 'sales', 'profit', 'salesKrw', 'profitKrw'] as const).map((c) => (
                  <th key={c} className={cn('px-3 py-3 font-normal', ['part', 'currency', 'cbm'].includes(c) ? 'text-left' : 'text-right')}>{t(`${p}.form.cols.${c}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SALES_PARTS.map((part) => {
                const r = f.rows[part.key]
                const money = (v: number) => `${part.currency === 'KRW' ? '₩' : '¥'}${v.toLocaleString('ko-KR')}`
                return (
                  <tr key={part.key} className="border-b border-divider">
                    <td className="px-3 py-2.5 font-bold whitespace-nowrap">{t(`${p}.parts.${part.key}`)}</td>
                    <td className="px-3 py-2.5">
                      <span className={cn('rounded px-1.5 py-0.5 text-xs font-semibold whitespace-nowrap', part.currency === 'KRW' ? 'bg-muted' : 'bg-warning-soft text-warning')}>
                        {t(`${p}.form.currencies.${part.currency}`)}
                      </span>
                    </td>
                    <td className="w-24 px-3 py-2.5">
                      {'cbm' in part ? <NumberInput className={cell} readOnly={readOnly} value={f.cbm} onChange={(v) => setValue('cbm', v)} aria-label="CBM" /> : '-'}
                    </td>
                    <td className="px-2 py-2.5">
                      <NumberInput className={cell} readOnly={readOnly} value={r.sales} format={money} onChange={set(part.key, 'sales', part.currency)} aria-label={`${t(`${p}.parts.${part.key}`)} ${t(`${p}.form.cols.sales`)}`} />
                    </td>
                    <td className="px-2 py-2.5">
                      <NumberInput className={cell} readOnly={readOnly} value={r.profit} format={money} onChange={set(part.key, 'profit', part.currency)} aria-label={`${t(`${p}.parts.${part.key}`)} ${t(`${p}.form.cols.profit`)}`} />
                    </td>
                    <td className="px-2 py-2.5"><Input readOnly className={cn(cell, 'bg-muted dark:bg-input/80')} value={won(krw(part.key, r.sales))} aria-label={t(`${p}.form.cols.salesKrw`)} /></td>
                    <td className="px-2 py-2.5"><Input readOnly className={cn(cell, 'bg-muted dark:bg-input/80')} value={won(krw(part.key, r.profit))} aria-label={t(`${p}.form.cols.profitKrw`)} /></td>
                  </tr>
                )
              })}
              <tr className="bg-foreground font-bold text-background">
                <td colSpan={5} className="px-3 py-3.5">{t(`${p}.form.total`, { month: m })}</td>
                <td className="px-3 py-3.5 text-right tabular-nums">{won(salesTotalKrw(f, 'sales'))}</td>
                <td className="px-3 py-3.5 text-right tabular-nums">{won(salesTotalKrw(f, 'profit'))}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-muted-foreground">{t(`${p}.form.note`, { month: m, year })}</p>
      </section>
    </div>
  )
}

/** 월 매출 입력: ?month=2026-10. 없으면 마지막으로 입력한 달의 다음 달 */
export default function SalesInput() {
  const [params] = useSearchParams()
  const { data: list = [], isPending } = useFinanceList<SalesData>('sales')
  if (isPending) return null
  const month = params.get('month') ?? (list[0] ? nextMonth(list[0].month) : thisMonth())
  const doc = list.find((d) => d.month === month)
  const prev = list.find((d) => d.month < month)
  return <Sheet key={`${month}-${doc?.revision ?? 0}`} month={month} doc={doc} prev={prev} />
}
