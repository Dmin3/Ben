import { zodResolver } from '@hookform/resolvers/zod'
import { useState, type ReactNode } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { FieldError } from '@/components/form/field'
import { ask } from '@/components/ui/ask'
import { Button } from '@/components/ui/button'
import { download } from '@/lib/download'
import { cny, day, signed } from '@/lib/format'
import { cn } from '@/lib/utils'
import { capitalSchema } from '../schema'
import { useStaff } from '../settings/data'
import { panel } from '../styles'
import { DarkBadge, PageHead, Panel } from '../ui'
import {
  BANKS,
  CAPITAL_ITEMS,
  KRW_HOLDINGS,
  capitalTotals,
  exportUrl,
  decodeCapital,
  emptyCapital,
  encodeCapital,
  krwToCny,
  nextMonth,
  thisMonth,
  useFinanceActions,
  useFinanceList,
  type CapitalData,
  type CapitalForm,
  type FinanceDoc,
} from './data'
import { NumberInput } from './number-input'

const p = 'adminPages.capital'

function Line({ label, sub, diff, children }: { label: string; sub?: string; diff: number | null; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-b border-divider py-3">
      <div className="min-w-0 flex-1">
        <div className="text-sm">{label}</div>
        {sub && <div className="text-xs text-muted-foreground tabular-nums">{sub}</div>}
      </div>
      {children}
      <span className={cn('w-20 text-right text-xs tabular-nums', diff === null ? 'text-subtle-foreground' : diff >= 0 ? 'text-success' : 'text-destructive')}>
        {diff === null ? '-' : `${diff >= 0 ? '+' : '-'}¥${Math.abs(Math.round(diff)).toLocaleString('ko-KR')}`}
      </span>
    </div>
  )
}

function Money({ value, onChange, readOnly, label }: { value: number; onChange?: (v: number) => void; readOnly?: boolean; label: string }) {
  const fixed = readOnly || !onChange
  return (
    <NumberInput
      value={value}
      format={(v) => `¥${cny(v)}`}
      onChange={onChange}
      readOnly={fixed}
      aria-label={label}
      className={cn('h-10 w-40 text-right font-bold tabular-nums', value < 0 && 'text-destructive', fixed && 'bg-muted dark:bg-input/80')}
    />
  )
}

function Total({ label, value }: { label: string; value: number }) {
  return (
    <div className="mt-4 flex items-center justify-between rounded-xl bg-foreground px-5 py-4 text-background">
      <b>{label}</b>
      <span className="text-2xl font-extrabold tabular-nums">¥{cny(value)}</span>
    </div>
  )
}

/** 한 달 정산 입력. 저장된 달이면 그 값, 새 달이면 전월 값으로 채워 시작한다 */
function Sheet({ month, doc, prev }: { month: string; doc?: FinanceDoc<CapitalData>; prev?: FinanceDoc<CapitalData> }) {
  const { t } = useTranslation()
  const { save, confirm, reopen } = useFinanceActions('capital')
  const staff = useStaff().data ?? []
  const before = prev ? decodeCapital(prev.data) : null
  const { control, setValue, getValues, handleSubmit, formState: { errors, isSubmitted } } = useForm<CapitalForm>({
    resolver: zodResolver(capitalSchema),
    defaultValues: doc ? decodeCapital(doc.data) : (before ?? emptyCapital()),
  })
  const f = useWatch({ control }) as CapitalForm
  const [busy, setBusy] = useState(false)
  const readOnly = doc?.status === 'CONFIRMED'
  const { capital, cash, diff } = capitalTotals(f)
  // 게이지: ±20,000 위안 범위에서 차이 위치
  const pos = Math.min(Math.max(50 + (diff / 20000) * 50, 2), 98)
  const m = Number(month.split('-')[1])
  const label = (key: string) =>
    t(KRW_HOLDINGS.includes(key as never) ? `${p}.holdings.${key as 'taeramKrw'}` : BANKS.includes(key as never) ? `${p}.bankItems.${key as 'taeramBank'}` : `${p}.items.${key as 'purchaseMargin'}`)
  const nameOf = (id: string | null) => staff.find((s) => s.id === id)?.name ?? '-'
  const vs = (now: number, old: number | undefined) => (before && old !== undefined ? now - old : null)
  const setIn = <S extends 'capital' | 'krw' | 'banks'>(section: S, key: keyof CapitalForm[S] & string) => (v: number) => setValue(`${section}.${key}` as 'capital.purchaseMargin', v)

  // 저장 → (확정이면) 확정. 임시저장은 환율 없이도 된다. BE는 저장할 때마다 revision을 올린다
  const store = async (andConfirm: boolean) => {
    let reason = ''
    if (andConfirm) {
      const answer = await ask({
        title: t(`${p}.confirmPrompt`, { month: m }),
        desc: t(`${p}.confirmDesc`),
        ok: t(`${p}.confirmMonth`, { month: m }),
        reason: { label: t(`${p}.confirmReasonLabel`), required: true, initial: t(`${p}.confirmReason`) },
      })
      if (answer === null) return
      reason = answer
    }
    setBusy(true)
    const saved = await save(month, doc?.revision ?? 0, encodeCapital(getValues(), label))
    if (saved && saved !== true && andConfirm) {
      if (await confirm(month, saved.revision, reason)) toast.success(t(`${p}.confirmedToast`))
    } else if (saved) toast.success(t('adminPages.draftSaved'))
    setBusy(false)
  }
  const unlock = async () => {
    const reason = await ask({
      title: t(`${p}.reopenPrompt`, { month: m }),
      desc: t(`${p}.reopenDesc`),
      ok: t(`${p}.reopen`),
      reason: { label: t(`${p}.reopenReasonLabel`), required: true },
    })
    if (reason === null || !doc) return
    if (await reopen(month, doc.revision, reason)) toast.success(t(`${p}.reopened`))
  }

  return (
    <>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title={t(`${p}.capital`)} action={<span className="text-xs text-muted-foreground">{t(`${p}.vsPrev`)}</span>}>
          {CAPITAL_ITEMS.map((key) => (
            <Line key={key} label={label(key)} diff={vs(f.capital[key], before?.capital[key])}>
              <Money label={label(key)} value={f.capital[key]} readOnly={readOnly} onChange={setIn('capital', key)} />
            </Line>
          ))}
          <Total label={t(`${p}.capitalTotal`)} value={capital} />
        </Panel>

        <Panel title={t(`${p}.cash`)} action={<span className="text-xs text-muted-foreground">{t(`${p}.vsPrev`)}</span>}>
          <div className="mb-3 flex items-center justify-between rounded-xl bg-warning-subtle/60 px-4 py-3 ring-1 ring-warning/30">
            <span className="text-sm">
              {t(`${p}.rate`)} <span className="text-xs text-muted-foreground">{t(`${p}.rateHint`)}</span>
            </span>
            <NumberInput value={f.rate} readOnly={readOnly} onChange={(v) => setValue('rate', v, { shouldValidate: isSubmitted })} aria-invalid={!!errors.rate} aria-label={t(`${p}.rate`)} className="h-10 w-28 text-right font-bold tabular-nums" />
          </div>
          <FieldError error={errors.rate?.message} className="-mt-1.5 mb-3 text-right" />
          <div className="flex justify-between rounded-lg bg-muted/60 px-3 py-2 text-xs font-semibold text-muted-foreground">
            <span>{t(`${p}.krw`)}</span>
            <span>{t(`${p}.krwHint`)}</span>
          </div>
          {KRW_HOLDINGS.map((key) => (
            <Line key={key} label={label(key)} diff={vs(krwToCny(f.krw[key], f.rate), before ? krwToCny(before.krw[key], before.rate) : undefined)}>
              <div className="flex flex-col items-end gap-1">
                <NumberInput
                  value={f.krw[key]}
                  format={(v) => `₩${v.toLocaleString('ko-KR')}`}
                  readOnly={readOnly}
                  aria-label={`${label(key)} ₩`}
                  onChange={(v) => setIn('krw', key)(Math.round(v))}
                  className={cn('h-9 w-40 text-right tabular-nums', f.krw[key] < 0 && 'text-destructive', readOnly && 'bg-muted dark:bg-input/80')}
                />
                <Money label={`${label(key)} ¥`} value={krwToCny(f.krw[key], f.rate)} />
              </div>
            </Line>
          ))}
          <div className="mt-3 flex justify-between rounded-lg bg-muted/60 px-3 py-2 text-xs font-semibold text-muted-foreground">
            <span>{t(`${p}.banks`)}</span>
            <span>{t(`${p}.banksHint`)}</span>
          </div>
          {BANKS.map((key) => (
            <Line key={key} label={label(key)} diff={vs(f.banks[key], before?.banks[key])}>
              <Money label={label(key)} value={f.banks[key]} readOnly={readOnly} onChange={setIn('banks', key)} />
            </Line>
          ))}
          <Total label={t(`${p}.cashTotal`)} value={cash} />
        </Panel>
      </div>

      <section className={cn(panel, 'mt-4 flex flex-wrap items-center gap-6 p-6')}>
        <div>
          <div className="text-sm text-muted-foreground">{t(`${p}.capitalTotal`)}</div>
          <div className="text-2xl font-extrabold tabular-nums">¥{cny(capital)}</div>
        </div>
        <span className="text-xl text-muted-foreground">−</span>
        <div>
          <div className="text-sm text-muted-foreground">{t(`${p}.cashTotal`)}</div>
          <div className="text-2xl font-extrabold tabular-nums">¥{cny(cash)}</div>
        </div>
        <span className="text-xl text-muted-foreground">=</span>
        <div className="min-w-48 flex-1">
          <div className="relative h-2 rounded-full bg-gradient-to-r from-danger-subtle via-success-soft to-danger-subtle">
            <span className="absolute -top-1 h-4 w-1 rounded bg-foreground" style={{ left: `${pos}%` }} />
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] text-muted-foreground">
            <span>−</span>
            {t(`${p}.diffHint`)}
            <span>+</span>
          </div>
        </div>
        <div className="text-right">
          <div className="text-sm text-muted-foreground">{t(`${p}.diff`)}</div>
          <div className={cn('text-3xl font-extrabold tabular-nums', Math.abs(diff) > 5000 ? 'text-warning' : 'text-success')}>¥{signed(diff).replace('+', '')}</div>
        </div>
      </section>

      <section className={cn(panel, 'mt-4 flex flex-wrap items-center gap-3 p-5')}>
        <p className="min-w-0 flex-1 text-[13px] text-muted-foreground">
          {doc
            ? readOnly
              ? t(`${p}.confirmedBy`, { name: nameOf(doc.confirmedBy), date: doc.confirmedAt ? day(doc.confirmedAt) : '-' })
              : t(`${p}.footer`, { writer: `${nameOf(doc.updatedBy)} · ${day(doc.updatedAt)}` })
            : t(`${p}.notSaved`)}
        </p>
        {doc && (
          <Button variant="outline" className="h-11" onClick={() => download(exportUrl('capital', month))}>
            {t('adminPages.finance.csv')}
          </Button>
        )}
        {readOnly ? (
          <Button variant="outline" className="h-11" onClick={unlock}>{t(`${p}.reopen`)}</Button>
        ) : (
          <>
            <Button variant="outline" className="h-11" disabled={busy} onClick={() => store(false)}>{t('adminPages.saveDraft')}</Button>
            <Button className="h-11 bg-foreground px-5 font-bold text-background hover:bg-foreground/90" disabled={busy} onClick={handleSubmit(() => store(true), () => toast.error(t('adminPages.validation.rate')))}>
              {t(`${p}.confirmMonth`, { month: m })}
            </Button>
          </>
        )}
      </section>
    </>
  )
}

/** 자본금정산 (최고관리자 전용): 자본금 토탈 − 보유 인민폐 토탈 = 차이 (0에 가까울수록 정상) */
export default function CapitalSettlement() {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const { data: list = [], isPending } = useFinanceList<CapitalData>('capital')
  const latest = list[0]?.month
  const month = params.get('month') ?? latest ?? thisMonth()
  const doc = list.find((d) => d.month === month)
  // 목록은 최신 달부터라 이 달보다 앞선 첫 문서가 전월 자료다
  const prev = list.find((d) => d.month < month)
  const chips = [...(doc ? [] : [{ month, status: 'NEW' as const }]), ...list.slice(0, 5)].sort((a, b) => b.month.localeCompare(a.month))
  const go = (m: string) => setParams({ month: m })

  return (
    <>
      <PageHead
        title={t(`${p}.title`)}
        badge={<DarkBadge>{t('adminPages.superBadge')}</DarkBadge>}
        desc={t(`${p}.desc`)}
        actions={
          <>
            <Button variant="outline" disabled={!latest || (!!params.get('month') && !doc)} onClick={() => latest && go(nextMonth(latest))}>{t(`${p}.newMonth`)}</Button>
            <Button variant="outline" className="border-violet-300 bg-violet-50 text-violet-700 hover:bg-violet-100 dark:bg-violet-950 dark:text-violet-300" onClick={() => toast(t('common.comingSoon'))}>
              {t(`${p}.aiDiff`)}
            </Button>
          </>
        }
      />

      <div className="mb-4 flex flex-wrap gap-2">
        {chips.map((h) => {
          const [y, mm] = h.month.split('-')
          const active = month === h.month
          return (
            <button
              key={h.month}
              type="button"
              aria-pressed={active}
              onClick={() => go(h.month)}
              className={cn('flex items-center gap-2 rounded-lg border px-3.5 py-2 text-sm font-semibold', active ? 'border-foreground bg-foreground text-background' : 'bg-card hover:bg-muted')}
            >
              {h.month === chips[0].month ? t(`${p}.month`, { year: y, month: Number(mm) }) : t(`${p}.shortMonth`, { month: Number(mm) })}
              <span className={cn('rounded px-1.5 text-[11px]', h.status === 'CONFIRMED' ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning')}>
                {t(`${p}.${h.status === 'CONFIRMED' ? 'confirmed' : h.status === 'NEW' ? 'notStarted' : 'drafting'}`)}
              </span>
            </button>
          )
        })}
        <Link to="/admin/finance/capital/history" className="flex items-center rounded-lg border bg-card px-3.5 py-2 text-sm font-semibold text-primary hover:bg-muted">
          {t(`${p}.allHistory`)}
        </Link>
      </div>

      {/* 저장·확정하면 revision이 바뀌어 저장된 값으로 다시 채운다 */}
      {!isPending && <Sheet key={`${month}-${doc?.revision ?? 0}`} month={month} doc={doc} prev={prev} />}
    </>
  )
}
