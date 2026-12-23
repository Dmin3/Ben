import { ArrowLeft, Search } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { ChartConfig } from '@/components/ui/chart'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'
import { KIND_STEPS, type OrderKind } from '@/components/order/steps'
import { panel } from './styles'
import { useAdminUser } from './me'

/** 관리자 화면 공통 부품. 시안의 카드·제목·지표·단계 막대를 한 모양으로 맞춘다 */

export function PageHead({
  crumb,
  back,
  title,
  badge,
  desc,
  actions,
}: {
  crumb?: string
  back?: { to: string; label: string }
  title: ReactNode
  badge?: ReactNode
  desc?: string
  actions?: ReactNode
}) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 space-y-1.5">
        {crumb && <div className="text-[13px] text-muted-foreground">{crumb}</div>}
        {back && (
          <Link to={back.to} className="flex w-fit items-center gap-1 text-[13px] text-muted-foreground hover:text-foreground">
            <ArrowLeft className="size-3.5" />
            {back.label}
          </Link>
        )}
        <h1 className="flex flex-wrap items-center gap-2 text-2xl font-bold">
          {title}
          {badge}
        </h1>
        {desc && <p className="text-sm text-muted-foreground">{desc}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  )
}

export function Panel({ title, action, className, children }: { title?: ReactNode; action?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cn(panel, 'min-w-0 p-5', className)}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-bold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

const TONES = {
  default: '',
  primary: 'text-primary',
  danger: 'text-destructive',
  warning: 'text-warning',
  success: 'text-success',
} as const
export type Tone = keyof typeof TONES

export function Stat({
  label,
  value,
  unit,
  note,
  tone = 'default',
  noteTone,
  highlight,
}: {
  label: ReactNode
  value: ReactNode
  unit?: string
  note?: ReactNode
  tone?: Tone
  noteTone?: Tone
  highlight?: 'primary' | 'warning' | 'danger'
}) {
  return (
    <div
      className={cn(
        panel,
        'p-5',
        highlight === 'primary' && 'ring-primary',
        highlight === 'warning' && 'bg-warning-subtle/40 ring-warning/50',
        highlight === 'danger' && 'bg-danger-subtle/40 ring-destructive/40',
      )}
    >
      <div className="text-[13px] text-muted-foreground">{label}</div>
      <div className={cn('mt-2 text-[26px] font-extrabold tabular-nums', TONES[tone])}>
        {value}
        {unit && <span className="ml-1 text-sm font-semibold">{unit}</span>}
      </div>
      {note && <div className={cn('mt-1.5 text-xs text-muted-foreground', noteTone && TONES[noteTone])}>{note}</div>}
    </div>
  )
}

/** 표 안 작은 단계 막대: 지난 단계 진하게, 현재 단계 밝게, 지연이면 현재 단계 빨강. step이 null이면 견적 중 */
export function StepBar({ kind, step, delayed, done }: { kind: OrderKind; step: number | null; delayed?: boolean; done?: boolean }) {
  const { t } = useTranslation()
  const steps = KIND_STEPS[kind]
  const now = step === null ? 'quote' : steps[step]
  return (
    <div className="min-w-32 space-y-1">
      <div className="flex gap-0.5">
        {steps.map((s, i) => (
          <span
            key={s}
            className={cn(
              'h-1 flex-1 rounded-full',
              step === null ? 'bg-border' : i < step || done ? 'bg-primary' : i === step ? (delayed ? 'bg-destructive' : 'bg-primary/50') : 'bg-border',
            )}
          />
        ))}
      </div>
      <div className="text-xs text-muted-foreground">{done ? t('adminPages.status.completed') : t('adminPages.stepNow', { step: t(`adminPages.steps.${now}`) })}</div>
    </div>
  )
}

/** 목록 위 검색칸. className은 바깥 칸의 폭 */
export function SearchBox({ className = 'w-full sm:w-72', ...props }: ComponentProps<typeof Input>) {
  const { t } = useTranslation()
  return (
    <div className={cn('relative', className)}>
      <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input aria-label={t('adminPages.search')} className="h-10 pl-9" {...props} />
    </div>
  )
}

/** 차트 제목 옆 색 범례 */
export function ChartLegend({ config }: { config: ChartConfig }) {
  return (
    <div className="flex gap-3 text-xs text-muted-foreground">
      {Object.entries(config).map(([k, c]) => (
        <span key={k} className="flex items-center gap-1.5">
          <span className="size-2.5 rounded-sm" style={{ background: c.color }} />
          {c.label}
        </span>
      ))}
    </div>
  )
}

/** 켜고 끄는 스위치 (고객 공개, 사용 여부 등) */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cn('relative h-5 w-9 shrink-0 rounded-full transition-colors', checked ? 'bg-primary' : 'bg-border')}
    >
      <span className={cn('absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow transition-transform', checked && 'translate-x-4')} />
    </button>
  )
}

/** 상태 칩: 선택은 파랑 채움, 숫자는 흐리게 (시안 주문관리·신규오더확인) */
export function StatusChips<T extends string>({
  options,
  value,
  onChange,
  danger,
}: {
  options: { value: T; label: string; count?: number }[]
  value: T
  onChange: (v: T) => void
  /** 빨간 글자로 보일 칩 (지연) */
  danger?: T
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {options.map((c) => {
        const on = value === c.value
        return (
          <button
            key={c.value}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(c.value)}
            className={cn(
              'h-8 rounded-full border px-3 text-xs font-semibold',
              on ? 'border-primary bg-primary text-primary-foreground' : c.value === danger ? 'text-destructive hover:bg-muted' : 'hover:bg-muted',
            )}
          >
            {c.label}
            {c.count !== undefined && <span className={cn('ml-1 font-normal tabular-nums', on ? 'text-primary-foreground/70 dark:text-primary-foreground' : 'text-subtle-foreground')}>{c.count}</span>}
          </button>
        )
      })}
    </div>
  )
}

/** 앞뒤에 단위가 붙은 입력칸 (¥ 200, 300 장) */
export function UnitInput({ before, after, className, ...props }: ComponentProps<typeof Input> & { before?: string; after?: string }) {
  const unit = 'pointer-events-none absolute top-1/2 -translate-y-1/2 text-sm text-muted-foreground'
  return (
    <div className={cn('relative', className)}>
      {before && <span className={cn(unit, 'left-3')}>{before}</span>}
      <Input {...props} className={cn('h-10', before && (before.length > 1 ? 'pl-17' : 'pl-7'), after && 'pr-9')} />
      {after && <span className={cn(unit, 'right-3')}>{after}</span>}
    </div>
  )
}

/** 고르기 상자 (값 목록이 단순한 곳) */
export function Pick({
  value,
  onChange,
  options,
  placeholder,
  label,
  className,
  disabled,
  invalid,
}: {
  value: string | null
  onChange: (v: string) => void
  options: { value: string; label: string }[]
  placeholder?: string
  label: string
  className?: string
  disabled?: boolean
  invalid?: boolean
}) {
  const { t } = useTranslation()
  return (
    <Select items={options} value={value} disabled={disabled} onValueChange={(v) => onChange((v as string) ?? '')}>
      <SelectTrigger aria-label={label} aria-invalid={invalid} className={cn('w-full bg-card data-[size=default]:h-10', className)}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {options.length === 0 && <p className="px-2 py-1.5 text-sm text-muted-foreground">{t('adminPages.none')}</p>}
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** react-hook-form에 연결한 고르기 상자. 빈 문자열은 고르지 않은 상태 */
export function FormPick<T extends FieldValues>({
  control,
  name,
  ...props
}: { control: Control<T>; name: FieldPath<T> } & Omit<ComponentProps<typeof Pick>, 'value' | 'onChange' | 'invalid'>) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => <Pick {...props} value={field.value || null} onChange={field.onChange} invalid={!!fieldState.error} />}
    />
  )
}

/** 최고관리자 전용 화면에 다른 역할이 들어오면 막는다 */
export function SuperOnly({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  if (useAdminUser().role === 'SUPER') return children
  return <p className={cn(panel, 'py-16 text-center text-sm text-muted-foreground')}>{t('adminPages.superOnly')}</p>
}

/** 제목 옆 "최고관리자 전용" 같은 짙은 배지 */
export function DarkBadge({ children }: { children: ReactNode }) {
  return <span className="rounded bg-foreground px-1.5 py-0.5 text-[11px] font-bold text-background">{children}</span>
}
