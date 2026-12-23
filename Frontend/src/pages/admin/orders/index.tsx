import { ChevronDown, ChevronLeft, ChevronRight, Search } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router'
import { FilterChips } from '@/components/filter-chips'
import { Pager } from '@/components/pager'
import { KindBadge } from '@/components/order/kind-badge'
import { KIND_STEPS, ORDER_KINDS, type OrderKind } from '@/components/order/steps'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { day, num } from '@/lib/format'
import { useDebounced, usePage } from '@/lib/hooks'
import { badgeOf, factoryLabel, ORDER_PAGE_SIZE, shortCode, totalQty, useOrderCounts, useOrders, type ApiOrder, type OrderFilter, type OrderQuery } from '@/lib/orders'
import { cn } from '@/lib/utils'
import { useCustomerList, useManagers } from '../customers/data'
import { useAdminDashboard } from '../dashboard'
import { panel, td, th } from '../styles'
import { PageHead, Pick, StatusChips, StepBar } from '../ui'
import { canRevert, useAdvance, useRejectRestore, useRevert } from './revert'

// 완료·반려된 오더는 각자의 칩에서만 보인다. 나머지 칩은 진행 중 오더를 서버가 거른다
type Filter = OrderFilter | 'completed' | 'rejected'
const FILTERS: Filter[] = ['all', 'waiting', 'needs_check', 'normal', 'ship_today', 'shipping', 'delayed', 'completed', 'rejected']

const STATUS = {
  needs_check: ['warning', 'needs_check'],
  delayed: ['danger', 'delayed'],
  normal: ['info', 'normal'],
  shipping: ['success', 'shipping'],
  quote_pending: ['neutral', 'quote'],
  completed: ['success', 'completed'],
  rejected: ['danger', 'rejected'],
} as const
const p = 'adminPages.orders'

function StatusBadge({ o }: { o: ApiOrder }) {
  const { t } = useTranslation()
  const [variant, key] = STATUS[badgeOf(o) as keyof typeof STATUS] ?? STATUS.normal
  return <Badge variant={variant}>{t(`adminPages.status.${key}`)}</Badge>
}

/** 고객사별 묶음의 제목 줄. 개수는 이 쪽에 보이는 줄이 아니라 그 고객사 전체 */
function CustomerHead({ id, name, balance, query, filter, colSpan, children }: { id: string; name: string; balance: number; query: OrderQuery; filter: OrderFilter; colSpan: number; children: ReactNode }) {
  const { t } = useTranslation()
  const counts = useOrderCounts({ ...query, accountId: id }, true)
  const active = query.status?.[0] === 'active'
  return (
    <tr className="border-b bg-muted/60">
      <td colSpan={colSpan} className="px-3 py-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <Link to={`/admin/customers/${id}`} className="font-bold hover:underline">{name}</Link>
          {counts && <span className="text-xs">{t(active && filter === 'all' ? `${p}.activeCount` : 'adminPages.count', { count: counts[filter] })}</span>}
          {active && !!counts?.delayed && <Badge variant="danger">{t(`${p}.delayedCount`, { count: counts.delayed })}</Badge>}
          {active && !!counts?.needs_check && <Badge variant="warning">{t(`${p}.checkCount`, { count: counts.needs_check })}</Badge>}
          <span className="ml-auto text-xs text-muted-foreground">
            {t(`${p}.balance`)}{' '}
            <b className={cn('text-sm tabular-nums', balance < 0 ? 'text-destructive' : 'text-foreground')}>
              {balance.toLocaleString('ko-KR')} {t('adminPages.yuanUnit')}
            </b>
          </span>
          {children}
        </div>
      </td>
    </tr>
  )
}

/** 종류별 가운데 칸 (전체오더종합은 'all'). 사입 품목 수는 목록에 없어 상세에서 본다 */
type Col = 'product' | 'partner' | 'factory' | 'qty' | 'due' | 'name' | 'shipDue' | 'boxes' | 'transport'
const COLS: Record<OrderKind | 'all', Col[]> = {
  all: ['product', 'partner', 'qty', 'due'],
  production: ['product', 'factory', 'qty', 'due'],
  purchase: ['name', 'shipDue'],
  logistics: ['name', 'partner', 'boxes', 'transport', 'due'],
}

function cell(o: ApiOrder, col: Col, t: TFunction) {
  const d = o.details
  const qty = totalQty(o)
  const tbd = t('adminPages.tbd')
  switch (col) {
    case 'product':
    case 'name':
      return o.productName
    case 'partner':
    case 'factory':
      return factoryLabel(d.factory ?? d.supplier) ?? '-'
    case 'qty':
      return qty ? t(`${p}.qtyPcs`, { qty: num(qty) }) : '-'
    case 'boxes':
      return [d.boxes && t(`${p}.boxCount`, { count: d.boxes }), d.cbm && `${d.cbm}CBM`].filter(Boolean).join(' · ') || '-'
    case 'transport':
      return d.shipping ? t(`newOrder.shippingMethods.${d.shipping.toLowerCase() as 'sea' | 'air' | 'express' | 'recommend'}`) : '-'
    case 'due':
      return d.dueDate ? day(d.dueDate) : tbd
    case 'shipDue':
      return o.shipDate ? day(o.shipDate) : tbd
  }
}

/**
 * 주문관리 표. kind가 없으면 전체오더종합(종류 탭), 있으면 그 종류만 보고 단계를 바로 바꾼다.
 * 고객사별(묶음) 또는 오더별(한 줄씩)로 본다
 */
export default function OrderBoard({ kind }: { kind?: OrderKind }) {
  const { t } = useTranslation()
  const [params, setParams] = useSearchParams()
  const [tab, setTab] = useState<OrderKind | 'all'>(kind ?? 'all')
  // 상태·단계 필터는 주소에 둔다. 홈 지표에서 걸어서 들어오고, 상세에서 뒤로 와도 남는다
  const filter = FILTERS.find((f) => f === params.get('filter')) ?? 'all'
  const step = kind && KIND_STEPS[kind].find((s) => s === params.get('step'))
  const setParam = (key: 'filter' | 'step', v: string) =>
    setParams((prev) => {
      if (v === 'all') prev.delete(key)
      else prev.set(key, v)
      return prev
    }, { replace: true })
  const [query, setQuery] = useState('')
  const [customer, setCustomer] = useState<string | null>(params.get('customer'))
  const [manager, setManager] = useState<string | null>(null)
  const [view, setView] = useState<'customer' | 'order'>('customer')
  const [collapsed, setCollapsed] = useState<string[]>([])
  const advance = useAdvance()
  const revert = useRevert()
  const rejectRestore = useRejectRestore()
  const managers = useManagers().data ?? []
  const nameOf = (id: string | null | undefined) => managers.find((m) => m.userId === id)?.name
  const customers = useCustomerList()
  const balances = new Map(customers.map((c) => [c.id, c.balance]))

  // 진행 중(승인된) 오더와 완료·반려된 오더. 검토·보완 중은 신규 오더 확인에서 본다
  const q = useDebounced(query.trim())
  const [page, setPage] = usePage(filter, step, tab, customer, manager, q, view)
  const base: OrderQuery = {
    kind: kind ?? (tab === 'all' ? undefined : tab),
    stage: step || undefined,
    accountId: customer && customer !== 'all' ? customer : undefined,
    managerId: manager && manager !== 'all' ? manager : undefined,
    q,
  }
  const isPast = filter === 'completed' || filter === 'rejected'
  const listed: OrderQuery = { ...base, status: [isPast ? filter : 'active'] }
  const condition = isPast ? 'all' : filter
  const { data } = useOrders({ ...listed, filter: condition, sort: view === 'customer' ? 'customer' : undefined, page }, true)
  const rows = data?.items ?? []
  const total = data?.total ?? 0
  // 서버가 고객사 이름순으로 준다. 쪽은 건수로 나눠서 경계에 걸린 고객사는 다음 쪽에 이어진다
  const groups = [...new Set(rows.map((o) => o.accountId!))].map((id) => ({ id, orders: rows.filter((o) => o.accountId === id) }))

  const activeCounts = useOrderCounts({ ...base, status: ['active'] }, true)
  const completed = useOrderCounts({ ...base, status: ['completed'] }, true)?.all
  const rejected = useOrderCounts({ ...base, status: ['rejected'] }, true)?.all
  const steps = useAdminDashboard().data?.stepCounts
  const kindCount = (k: OrderKind) => steps?.[k].reduce((s, n) => s + n, 0) ?? 0
  const kindTabs = (['all', ...ORDER_KINDS] as const).map((k) => ({ value: k, label: t(`${p}.kinds.${k}`), count: steps && (k === 'all' ? ORDER_KINDS.reduce((s, x) => s + kindCount(x), 0) : kindCount(k)) }))
  const waitingLabel = kind === 'logistics' ? 'inbound_wait' : kind ? 'quote' : 'waiting'
  const filterChips = FILTERS.map((f) => ({ value: f, label: t(`${p}.filters.${f === 'waiting' ? waitingLabel : f}`), count: f === 'completed' ? completed : f === 'rejected' ? rejected : activeCounts?.[f] }))

  const cols = COLS[kind ?? 'all']
  const colCount = cols.length + 6 + (kind ? 1 : 0) + (view === 'order' ? 1 : 0)

  // 행 그리기 (컴포넌트로 빼면 단계 변경 상태를 넘겨야 해서 함수로 둔다)
  const row = (o: ApiOrder, showCustomer?: boolean) => {
    return (
      <tr key={o.id} className="border-b border-divider hover:bg-muted/40">
        <td className={td}>
          <div className="flex items-center gap-1.5">
            {!kind && <KindBadge kind={o.kind} />}
            <Link to={`/admin/orders/${o.id}`} title={o.orderCode} className="font-semibold text-primary hover:underline">
              {shortCode(o.orderCode)}
            </Link>
          </div>
        </td>
        {showCustomer && <td className={td}>{o.customerName}</td>}
        {cols.map((k) => (
          <td key={k} className={cn(td, 'tabular-nums', k === 'qty' && 'text-right', k === 'due' && badgeOf(o) === 'delayed' && 'font-semibold text-destructive')}>{cell(o, k, t)}</td>
        ))}
        <td className={td}><StepBar kind={o.kind} step={o.step} delayed={badgeOf(o) === 'delayed'} done={o.status === 'completed'} /></td>
        <td className={cn(td, 'font-bold text-primary tabular-nums')}>{o.progress}%</td>
        {kind && (
          <td className={td}>
            <div className="flex gap-1">
              {o.status === 'rejected' && (
                <Button variant="outline" size="sm" onClick={() => rejectRestore(o)}>
                  {t(`${p}.restore`)}
                </Button>
              )}
              {canRevert(o) && (
                <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => revert(o)} aria-label={t(`${p}.prevStep`)} title={t(`${p}.prevStep`)}>
                  <ChevronLeft />
                </Button>
              )}
              {o.status === 'active' && (
                <Button variant="outline" size="sm" className="font-semibold text-primary" onClick={() => advance(o)}>
                  {o.step === o.steps.length - 1 ? t(`${p}.completeStep`) : t(`${p}.nextStep`)} <ChevronRight />
                </Button>
              )}
            </div>
          </td>
        )}
        <td className={td}>
          <div>{nameOf(o.managerId) ?? '-'}</div>
          <div className="text-xs text-subtle-foreground">{o.assistantId ? t(`${p}.sub`, { name: nameOf(o.assistantId) ?? '-' }) : t(`${p}.subNone`)}</div>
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
            setParam('filter', 'all')
          }}
          className="mb-4"
        />
      )}

      <section className={cn(panel, 'overflow-hidden')}>
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} maxLength={100} onChange={(e) => setQuery(e.target.value)} placeholder={t(`${p}.searchPlaceholder`)} aria-label={t('adminPages.search')} className="h-10 pl-9" />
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
              options={[{ value: 'all', label: t(`${p}.allManagers`) }, ...managers.map((m) => ({ value: m.userId, label: m.name }))]}
            />
            {kind && (
              <Pick
                className="w-36"
                label={t(`${p}.allSteps`)}
                value={step ?? 'all'}
                onChange={(v) => setParam('step', v)}
                options={[{ value: 'all', label: t(`${p}.allSteps`) }, ...KIND_STEPS[kind].map((s) => ({ value: s, label: t(`adminPages.steps.${s}`) }))]}
              />
            )}
            <div role="radiogroup" className="ml-auto flex rounded-lg border p-0.5">
              {(['customer', 'order'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={view === v}
                  onClick={() => setView(v)}
                  className={cn('rounded-md px-3 py-1.5 text-[13px] font-semibold', view === v ? 'bg-primary-soft text-accent-foreground' : 'text-muted-foreground')}
                >
                  {t(`${p}.${v === 'customer' ? 'byCustomer' : 'byOrder'}`)}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">{t(`${p}.statusLabel`)}</span>
            <StatusChips options={filterChips} value={filter} onChange={(v) => setParam('filter', v)} danger="delayed" />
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
              groups.map(({ id, orders }) => {
                const open = !collapsed.includes(id)
                return (
                  <tbody key={id}>
                    <CustomerHead id={id} name={orders[0].customerName ?? '-'} balance={Number(balances.get(id) ?? 0)} query={listed} filter={condition} colSpan={colCount}>
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setCollapsed((l) => (open ? [...l, id] : l.filter((x) => x !== id)))}
                        className="flex items-center gap-0.5 text-xs text-muted-foreground hover:text-foreground"
                      >
                        {t(`${p}.${open ? 'collapse' : 'expand'}`)}
                        <ChevronDown className={cn('size-3.5 transition-transform', open && 'rotate-180')} />
                      </button>
                    </CustomerHead>
                    {open && orders.map((o) => row(o))}
                  </tbody>
                )
              })
            )}
          </table>
        </div>
        <div className="border-t px-4 py-3 text-xs text-muted-foreground">
          {t(`${p}.footer`, { orders: total })}
        </div>
        <Pager page={page} total={total} pageSize={ORDER_PAGE_SIZE} onChange={setPage} className="border-t p-3" />
      </section>
    </div>
  )
}
