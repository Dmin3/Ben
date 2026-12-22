import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { KindTabs, type KindTab } from '@/components/order/kind-tabs'
import { Pager } from '@/components/pager'
import { usePage } from '@/lib/hooks'
import { ORDER_PAGE_SIZE, useAllOrders, useOrders, type ApiOrder } from '@/lib/orders'
import { cn } from '@/lib/utils'
import { TaskCard } from './task-card'

const TABS = ['active', 'done', 'all'] as const
type Tab = (typeof TABS)[number]

const newest = (...lists: ApiOrder[][]) => lists.flat().sort((a, b) => b.createdAt.localeCompare(a.createdAt))

export default function Tasks() {
  const { t } = useTranslation()
  const [tab, setTab] = useState<Tab>('active')
  const [kind, setKind] = useState<KindTab>('all')
  const [page, setPage] = usePage(tab, kind)
  const k = kind === 'all' ? undefined : kind
  // BE는 상태를 하나씩만 거른다. 진행 중·완료는 상태별로 모두 받아 합치고, 전체는 서버에서 한 쪽씩 받는다
  const active = newest(useAllOrders({ kind: k, status: 'pending' }), useAllOrders({ kind: k, status: 'needs_info' }), useAllOrders({ kind: k, status: 'active' }))
  const done = newest(useAllOrders({ kind: k, status: 'completed' }, false, tab === 'done'), useAllOrders({ kind: k, status: 'rejected' }, false, tab === 'done'))
  const all = useOrders({ kind: k, page: tab === 'all' ? page : 1 }).data
  const list = tab === 'done' ? done : active
  const rows = tab === 'all' ? (all?.items ?? []) : list.slice((page - 1) * ORDER_PAGE_SIZE, page * ORDER_PAGE_SIZE)
  const total = tab === 'all' ? (all?.total ?? 0) : list.length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <h1 className="text-[22px] font-bold">{t('nav.tasks')}</h1>
        <KindTabs value={kind} onChange={setKind} />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">
          {t('tasks.summaryTitle')}{' '}
          <span className="text-[13px] font-normal text-muted-foreground">{t('tasks.inProgressCount', { count: active.length })}</span>
        </h2>
        {/* 진행 중 / 완료 / 전체 */}
        <div className="flex rounded-xl bg-card p-1 ring-1 ring-border">
          {TABS.map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={tab === key}
              onClick={() => setTab(key)}
              className={cn(
                'h-8 rounded-lg px-4 text-[13px] font-semibold transition-colors',
                tab === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t(`tasks.tabs.${key}`)}
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="rounded-2xl bg-card py-16 text-center text-sm text-muted-foreground ring-1 ring-border">{t('tasks.empty')}</p>
      ) : (
        <div className="space-y-4">
          {rows.map((o) => (
            <TaskCard key={o.id} order={o} />
          ))}
          <Pager page={page} total={total} pageSize={ORDER_PAGE_SIZE} onChange={setPage} />
        </div>
      )}
    </div>
  )
}
