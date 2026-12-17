import { ChevronDown, Search } from 'lucide-react'
import { useState } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { toast } from 'sonner'
import { FilterChips } from '@/components/filter-chips'
import { KindBadge } from '@/components/order/kind-badge'
import { KIND_STEPS, ORDER_KINDS, progressOf, type OrderKind } from '@/components/order/steps'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { findFactory } from '@/mocks/factories'
import { adminOrders, customers, kindStep, managers, type AdminOrder } from '@/mocks/admin'
import { panel, td, th } from '../styles'
import { PageHead, Pick, StatusChips, StepBar } from '../ui'

type Filter = 'all' | 'waiting' | 'needs_check' | 'normal' | 'shipping' | 'delayed'
const FILTERS: Filter[] = ['all', 'waiting', 'needs_check', 'normal', 'shipping', 'delayed']
const inFilter = (o: AdminOrder, f: Filter) => f === 'all' || (f === 'waiting' ? o.status === 'quote' : o.status === f)

const STATUS_BADGE = { needs_check: 'warning', delayed: 'danger', normal: 'info', shipping: 'success', quote: 'neutral' } as const
const p = 'adminPages.orders'

function StatusBadge({ o }: { o: AdminOrder }) {
  const { t } = useTranslation()
  const key = o.status === 'quote' && o.kind === 'logistics' ? 'inbound_wait' : o.status
  return <Badge variant={STATUS_BADGE[o.status]}>{t(`adminPages.status.${key}`)}</Badge>
}

/** 종류별 가운데 칸 (전체오더종합은 'all') */
type Col = 'product' | 'partner' | 'factory' | 'qty' | 'due' | 'name' | 'source' | 'itemsQty' | 'shipDue' | 'boxes' | 'transport'
const COLS: Record<OrderKind | 'all', Col[]> = {
  all: ['product', 'partner', 'qty', 'due'],
  production: ['product', 'factory', 'qty', 'due'],
  purchase: ['name', 'source', 'itemsQty', 'shipDue'],
  logistics: ['name', 'boxes', 'transport', 'due'],
}

function cell(o: AdminOrder, col: Col, t: TFunction) {
  const qty = o.quantity?.toLocaleString('ko-KR')
  const tbd = t('adminPages.tbd')
  switch (col) {
    case 'product':
    case 'name':
      return o.product
    case 'partner':
    case 'factory':
      return (o.factoryId && findFactory(o.factoryId)?.name) || o.source || <span className="text-subtle-foreground">{t(`${p}.quoting`)}</span>
    case 'qty':
      return qty ? t(`${p}.qtyPcs`, { qty }) : o.kind === 'logistics' ? '-' : tbd
    case 'source':
    case 'boxes':
      return o.source
    case 'itemsQty':
      return t(`${p}.itemsQty`, { items: o.items, qty })
    case 'transport':
      return o.shipping ? t(`${p}.transport.${o.shipping}`) : '-'
    case 'due':
    case 'shipDue':
      return o.dueDate ?? tbd
  }
}

/**
 * 주문관리 표. kind가 없으면 전체오더종합(종류 탭), 있으면 그 종류만 보고 단계를 바로 바꾼다.
 * 고객사별(묶음) 또는 오더별(한 줄씩)로 본다
 */
export default function OrderBoard({ kind }: { kind?: OrderKind }) {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  const [tab, setTab] = useState<OrderKind | 'all'>(kind ?? 'all')
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [customer, setCustomer] = useState<string | null>(params.get('customer'))
  const [manager, setManager] = useState<string | null>(null)
  const [view, setView] = useState<'customer' | 'order'>('customer')
  const [collapsed, setCollapsed] = useState<string[]>([])
  // ponytail: 단계 변경은 화면 안에서만 바뀐다. 주문 API가 생기면 서버에 저장
  const [moved, setMoved] = useState<Record<string, number>>({})
  const stepOf = (o: AdminOrder) => moved[o.id] ?? kindStep(o)

  // TODO(API): 주문 목록 API (검색·필터는 서버에서)
  const q = query.trim().toLowerCase()
  const ofKind = adminOrders.filter((o) => tab === 'all' || o.kind === tab)
  const matched = ofKind.filter((o) => {
    const c = customers.find((x) => x.id === o.customerId)
    return (
      (!customer || customer === 'all' || o.customerId === customer) &&
      (!manager || manager === 'all' || o.main === manager || o.sub === manager) &&
      (!q || [o.id, o.product, c?.name].some((v) => v?.toLowerCase().includes(q)))
    )
  })
  const rows = matched.filter((o) => inFilter(o, filter))
  const groups = customers.map((c) => ({ c, orders: rows.filter((o) => o.customerId === c.id) })).filter((g) => g.orders.length)

  const kindTabs = (['all', ...ORDER_KINDS] as const).map((k) => ({ value: k, label: t(`${p}.kinds.${k}`), count: adminOrders.filter((o) => k === 'all' || o.kind === k).length }))
  const waitingLabel = kind === 'logistics' ? 'inbound_wait' : kind ? 'quote' : 'waiting'
  const filterChips = FILTERS.map((f) => ({ value: f, label: t(`${p}.filters.${f === 'waiting' ? waitingLabel : f}`), count: matched.filter((o) => inFilter(o, f)).length }))

  const change = (o: AdminOrder, i: number) => {
    setMoved((m) => ({ ...m, [o.id]: i }))
    toast.success(t(`${p}.stepChanged`, { id: o.id, step: t(`adminPages.steps.${KIND_STEPS[o.kind][i]}`) }))
  }

  const cols = COLS[kind ?? 'all']
  const colCount = cols.length + 6 + (kind ? 1 : 0) + (view === 'order' ? 1 : 0)

  // 행 그리기 (컴포넌트로 빼면 단계 변경 상태를 넘겨야 해서 함수로 둔다)
  const row = (o: AdminOrder, showCustomer?: boolean) => {
    const step = stepOf(o)
    return (
      <tr key={o.id} className="border-b border-divider hover:bg-muted/40">
        <td className={td}>
          <div className="flex items-center gap-1.5">
            {!kind && <KindBadge kind={o.kind} />}
            {o.kind === 'production' ? (
              <Link to={`/admin/orders/${o.id}`} className="font-semibold text-primary hover:underline">{o.id}</Link>
            ) : (
              <span className="font-semibold text-primary">{o.id}</span>
            )}
          </div>
        </td>
        {showCustomer && <td className={td}>{customers.find((c) => c.id === o.customerId)?.name}</td>}
        {cols.map((k) => (
          <td key={k} className={cn(td, 'tabular-nums', k === 'qty' && 'text-right', k === 'due' && o.delayed && 'font-semibold text-destructive')}>{cell(o, k, t)}</td>
        ))}
        <td className={td}><StepBar kind={o.kind} step={step} delayed={o.delayed} /></td>
        <td className={cn(td, 'font-bold text-primary tabular-nums')}>{step === null ? '-' : `${progressOf(o.kind, step)}%`}</td>
        {kind && (
          <td className={td}>
            {step === null ? (
              <span className="text-subtle-foreground">-</span>
            ) : (
              <Pick
                className="w-28 font-semibold text-primary"
                label={t(`${p}.cols.change`)}
                value={String(step)}
                onChange={(v) => change(o, Number(v))}
                options={KIND_STEPS[o.kind].map((s, i) => ({ value: String(i), label: t(`adminPages.steps.${s}`) }))}
              />
            )}
          </td>
        )}
        <td className={td}>
          <div>{o.main}</div>
          <div className="text-xs text-subtle-foreground">{o.sub ? t(`${p}.sub`, { name: o.sub }) : t(`${p}.subNone`)}</div>
        </td>
        <td className={td}><StatusBadge o={o} /></td>
      </tr>
    )
  }

  const title = kind ? t(`${p}.boards.${kind}.title`) : t(`${p}.title`)
  return (
    <div>
      <PageHead
        crumb={`${t('admin.nav.orders')} › ${title}`}
        title={title}
        desc={kind ? t(`${p}.boards.${kind}.desc`) : t(`${p}.desc`)}
        actions={
          kind === 'purchase' && (
            <Button variant="outline" nativeButton={false} render={<Link to="/admin/sourcing/orders" />}>
              {t(`${p}.received`)}
            </Button>
          )
        }
      />
      {!kind && (
        <FilterChips
          options={kindTabs}
          value={tab}
          onChange={(v) => {
            setTab(v)
            setFilter('all')
          }}
          className="mb-4"
        />
      )}

      <section className={cn(panel, 'overflow-hidden')}>
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t(`${p}.searchPlaceholder`)} aria-label={t('adminPages.search')} className="h-10 pl-9" />
            </div>
            <Pick
              className="w-36"
              label={t(`${p}.allCustomers`)}
              value={customer}
              onChange={setCustomer}
              placeholder={t(`${p}.allCustomers`)}
              options={[{ value: 'all', label: t(`${p}.allCustomers`) }, ...customers.map((c) => ({ value: c.id, label: c.name }))]}
            />
            <Pick
              className="w-36"
              label={t(`${p}.allManagers`)}
              value={manager}
              onChange={setManager}
              placeholder={t(`${p}.allManagers`)}
              options={[{ value: 'all', label: t(`${p}.allManagers`) }, ...managers.map((m) => ({ value: m.name, label: m.name }))]}
            />
            <div role="radiogroup" className="ml-auto flex rounded-lg border p-0.5">
              {(['customer', 'order'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={view === v}
                  onClick={() => setView(v)}
                  className={cn('rounded-md px-3 py-1.5 text-[13px] font-semibold', view === v ? 'bg-primary-soft text-primary' : 'text-muted-foreground')}
                >
                  {t(`${p}.${v === 'customer' ? 'byCustomer' : 'byOrder'}`)}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">{t(`${p}.statusLabel`)}</span>
            <StatusChips options={filterChips} value={filter} onChange={setFilter} danger="delayed" />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[1040px]">
            <thead>
              <tr className="border-y bg-muted/40">
                <th className={th}>{t(`${p}.cols.order`)}</th>
                {view === 'order' && <th className={th}>{t(`${p}.cols.customer`)}</th>}
                {cols.map((k) => (
                  <th key={k} className={cn(th, k === 'qty' && 'text-right')}>{t(`${p}.cols.${k}`)}</th>
                ))}
                <th className={th}>{t(`${p}.cols.step`)}</th>
                <th className={th}>{t(`${p}.cols.rate`)}</th>
                {kind && <th className={th}>{t(`${p}.cols.change`)}</th>}
                <th className={th}>{t(`${p}.cols.manager`)}</th>
                <th className={th}>{t(`${p}.cols.status`)}</th>
              </tr>
            </thead>
            {rows.length === 0 ? (
              <tbody>
                <tr>
                  <td colSpan={colCount} className="py-14 text-center text-sm text-muted-foreground">{t(`${p}.empty`)}</td>
                </tr>
              </tbody>
            ) : view === 'order' ? (
              <tbody>{rows.map((o) => row(o, true))}</tbody>
            ) : (
              groups.map(({ c, orders }) => {
                const open = !collapsed.includes(c.id)
                const delayed = orders.filter((o) => o.status === 'delayed').length
                const check = orders.filter((o) => o.status === 'needs_check').length
                return (
                  <tbody key={c.id}>
                    <tr className="border-b bg-muted/60">
                      <td colSpan={colCount} className="px-3 py-3">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                          <Link to={`/admin/customers/${c.id}`} className="font-bold hover:underline">{c.name}</Link>
                          <span className="text-xs text-muted-foreground">{c.owner}</span>
                          <span className="text-xs">{t(`${p}.activeCount`, { count: orders.length })}</span>
                          {delayed > 0 && <Badge variant="danger">{t(`${p}.delayedCount`, { count: delayed })}</Badge>}
                          {check > 0 && <Badge variant="warning">{t(`${p}.checkCount`, { count: check })}</Badge>}
                          <span className="ml-auto text-xs text-muted-foreground">
                            {t(`${p}.balance`)}{' '}
                            <b className={cn('text-sm tabular-nums', c.balance < 0 ? 'text-destructive' : 'text-foreground')}>
                              {c.balance.toLocaleString('ko-KR')} {t('adminPages.yuanUnit')}
                            </b>
                          </span>
                          <button
                            type="button"
                            aria-expanded={open}
                            onClick={() => setCollapsed((l) => (open ? [...l, c.id] : l.filter((x) => x !== c.id)))}
                            className="flex items-center gap-0.5 text-xs text-muted-foreground hover:text-foreground"
                          >
                            {t(`${p}.${open ? 'collapse' : 'expand'}`)}
                            <ChevronDown className={cn('size-3.5 transition-transform', open && 'rotate-180')} />
                          </button>
                        </div>
                      </td>
                    </tr>
                    {open && orders.map((o) => row(o))}
                  </tbody>
                )
              })
            )}
          </table>
        </div>
        <div className="border-t px-4 py-3 text-xs text-muted-foreground">
          {t(`${p}.footer`, { customers: groups.length, orders: rows.length })}
        </div>
      </section>
    </div>
  )
}
