import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import { ORDER_KINDS, type OrderKind } from './steps'

export type KindTab = OrderKind | 'all'

/** 오더 종류 탭 (전체 · 생산 · 사입 · 물류). counts를 주면 옆에 건수를 붙인다 */
export function KindTabs<T extends KindTab>({
  value,
  onChange,
  tabs = ['all', ...ORDER_KINDS] as T[],
  counts,
  label,
  className,
}: {
  value: T
  onChange: (v: T) => void
  tabs?: T[]
  counts?: Partial<Record<KindTab, number>>
  label?: (k: T) => string
  className?: string
}) {
  const { t } = useTranslation()
  return (
    <div role="tablist" className={cn('inline-flex shrink-0 rounded-lg bg-border p-1', className)}>
      {tabs.map((k) => (
        <button
          key={k}
          type="button"
          role="tab"
          aria-selected={value === k}
          onClick={() => onChange(k)}
          className={cn(
            'rounded-md px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap transition-colors',
            value === k ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {label ? label(k) : t(`order.kinds.${k}`)}
          {counts?.[k] !== undefined && <span className="ml-1 font-normal tabular-nums">{counts[k]}</span>}
        </button>
      ))}
    </div>
  )
}
