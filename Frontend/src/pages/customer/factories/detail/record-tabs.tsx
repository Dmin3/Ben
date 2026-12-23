import { Download, FileText } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Pager } from '@/components/pager'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { OrderStatusBadge } from '@/components/order/order-status-badge'
import { day, num } from '@/lib/format'
import { useOemProducts } from '@/lib/oem'
import { badgeOf, ORDER_PAGE_SIZE, shortCode, totalQty, useOrders } from '@/lib/orders'
import { download } from '@/lib/download'
import { cn } from '@/lib/utils'
import { ProductCard } from '../../products/product-card'
import { fileSize, useFactoryFiles, useFactoryIssues, type FactoryDetail as Factory } from '../data'

const box = 'rounded-2xl bg-card ring-1 ring-border'

function Empty() {
  const { t } = useTranslation()
  return <p className={cn(box, 'py-16 text-center text-sm text-muted-foreground')}>{t('factories.tabEmpty')}</p>
}

const HISTORY_COLS = 'grid grid-cols-[110px_minmax(0,1fr)_96px_96px_84px] items-center gap-4'

/** BEN이 이 공장에 배정한 생산 오더 */
export function HistoryTab({ factory }: { factory: Factory }) {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)
  const { data } = useOrders({ kind: 'production', factoryId: factory.id, page })
  const rows = data?.items ?? []
  if (rows.length === 0) return <Empty />
  return (
    <div className={cn(box, 'overflow-x-auto')}>
      <div className="min-w-[600px]">
        <div className={cn(HISTORY_COLS, 'border-b px-5 py-3 text-xs text-subtle-foreground')}>
          <span>{t('factories.history.order')}</span>
          <span>{t('factories.history.product')}</span>
          <span className="text-right">{t('factories.history.quantity')}</span>
          <span>{t('factories.history.date')}</span>
          <span>{t('factories.history.status')}</span>
        </div>
        {rows.map((o) => (
          <Link key={o.id} to={`/orders/${o.id}`} className={cn(HISTORY_COLS, 'border-b border-divider px-5 py-3.5 text-sm last:border-0 hover:bg-muted/60')}>
            <span className="font-semibold text-primary tabular-nums" title={o.orderCode}>{shortCode(o.orderCode)}</span>
            <span className="truncate">{o.productName}</span>
            <span className="text-right tabular-nums">{totalQty(o) ? t('units.pcs', { qty: num(totalQty(o)!) }) : '-'}</span>
            <span className="tabular-nums">{day(o.createdAt)}</span>
            <OrderStatusBadge status={badgeOf(o)} />
          </Link>
        ))}
      </div>
      <Pager page={page} total={data?.total ?? 0} pageSize={ORDER_PAGE_SIZE} onChange={setPage} className="border-t p-3" />
    </div>
  )
}

const PRODUCT_PAGE_SIZE = 12
/** 이 공장에서 만드는 내 제작상품 */
export function ProductsTab({ factory }: { factory: Factory }) {
  const [page, setPage] = useState(1)
  const { data } = useOemProducts({ factoryId: factory.id, page, pageSize: PRODUCT_PAGE_SIZE })
  if (!data?.items.length) return <Empty />
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {data.items.map((p) => (
          <ProductCard key={p.id} product={p} />
        ))}
      </div>
      <Pager page={page} total={data.total} pageSize={PRODUCT_PAGE_SIZE} onChange={setPage} />
    </div>
  )
}

export function IssuesTab({ factory }: { factory: Factory }) {
  const { t } = useTranslation()
  const { data: issues = [] } = useFactoryIssues(factory.id)
  if (issues.length === 0) return <Empty />

  return (
    <ul className={cn(box, 'divide-y divide-divider')}>
      {issues.map((i) => (
        <li key={i.id} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-5 py-4">
          <Badge variant={i.type === 'defect' ? 'danger' : i.type === 'delay' ? 'warning' : 'neutral'}>
            {t(`factories.issueTypes.${i.type}`)}
          </Badge>
          <span className="order-first min-w-0 basis-full sm:order-none sm:flex-1 text-sm font-semibold">{i.title}</span>
          <span className="text-xs text-muted-foreground tabular-nums">
            {i.orderCode && (
              <>
                <Link to={`/orders/${i.orderCode}`} className="font-semibold text-primary hover:underline">
                  {i.orderCode}
                </Link>
                {' · '}
              </>
            )}
            {day(i.occurredAt)}
          </span>
          <Badge variant={i.resolved ? 'success' : 'info'}>{t(`factories.issueStatus.${i.resolved ? 'resolved' : 'open'}`)}</Badge>
        </li>
      ))}
    </ul>
  )
}

export function FilesTab({ factory }: { factory: Factory }) {
  const { t } = useTranslation()
  const { data: files = [] } = useFactoryFiles(factory.id)
  if (files.length === 0) return <Empty />

  return (
    <ul className={cn(box, 'divide-y divide-divider')}>
      {files.map((f) => (
        <li key={f.id} className="flex items-center gap-3 px-5 py-3.5">
          <FileText className="size-5 shrink-0 text-subtle-foreground" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{f.name}</div>
            <div className="text-xs text-muted-foreground tabular-nums">
              {fileSize(f.sizeBytes)} · {day(f.createdAt)}
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => download(`/api/factories/${factory.id}/files/${f.id}/download`)}>
            <Download /> {t('factories.download')}
          </Button>
        </li>
      ))}
    </ul>
  )
}
