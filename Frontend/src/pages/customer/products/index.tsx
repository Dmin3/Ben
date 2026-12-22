import { Info, LayoutGrid, List } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { FilterChips } from '@/components/filter-chips'
import { Pager } from '@/components/pager'
import { SearchInput } from '@/components/form/search-input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { categories } from '@/lib/categories'
import { useOemProducts, type OemSort } from '@/lib/oem'
import { useDebounced, usePage } from '@/lib/hooks'
import { cn } from '@/lib/utils'
import { ProductCard, ProductTable } from './product-card'
import { ProductTabs } from './tabs'

const SORTS: OemSort[] = ['recent', 'runs', 'priceLow']
const PAGE_SIZE = 12

const triggerClass = 'h-10 bg-card px-3 data-[size=default]:h-10'

export default function Products() {
  const { t } = useTranslation()
  const [category, setCategory] = useState('all')
  const [sort, setSort] = useState<OemSort>('recent')
  const [query, setQuery] = useState('')
  const [view, setView] = useState<'grid' | 'list'>('grid')

  const q = useDebounced(query.trim())
  const [page, setPage] = usePage(q, category, sort)
  const { data, isPending } = useOemProducts({ q, category: category === 'all' ? undefined : category, sort, page, pageSize: PAGE_SIZE })
  const rows = data?.items ?? []
  const total = data?.total ?? 0

  // ponytail: 서버가 카테고리별 개수를 주지 않아 고른 칩에만 개수를 보여 준다
  const categoryOptions = [{ value: 'all', label: t('products.categories.all') }, ...categories].map((c) => ({ ...c, count: c.value === category ? total : undefined }))
  const sortItems = SORTS.map((s) => ({ value: s, label: t(`products.sort.${s}`) }))

  return (
    <div className="space-y-5">
      <ProductTabs />

      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold">
            {t('products.heading')}{' '}
            <span className="text-[13px] font-normal text-muted-foreground">{t('products.count', { count: total })}</span>
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">{t('products.description')}</p>
        </div>
        {/* 카드 / 목록 보기 */}
        <div className="flex shrink-0 rounded-xl bg-card p-1 ring-1 ring-border">
          {(
            [
              ['grid', LayoutGrid, t('products.viewGrid')],
              ['list', List, t('products.viewList')],
            ] as const
          ).map(([key, Icon, label]) => (
            <button
              key={key}
              type="button"
              aria-label={label}
              aria-pressed={view === key}
              onClick={() => setView(key)}
              className={cn(
                'flex size-9 items-center justify-center rounded-lg transition-colors',
                view === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon className="size-4" />
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <FilterChips options={categoryOptions} value={category} onChange={setCategory} />
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <Select items={sortItems} value={sort} onValueChange={(v) => setSort((v as OemSort) ?? 'recent')}>
            <SelectTrigger className={triggerClass} aria-label={t('products.sort.recent')}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {sortItems.map((s) => (
                <SelectItem key={s.value} value={s.value}>
                  {s.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <SearchInput
            value={query}
            maxLength={100}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('products.searchPlaceholder')}
            className="col-span-2 sm:w-60 [&_input]:h-10"
          />
        </div>
      </div>

      <p className="flex gap-2 rounded-xl bg-accent px-4 py-3 text-xs leading-relaxed text-accent-foreground">
        <Info className="mt-px size-3.5 shrink-0" />
        {t('products.notice')}
      </p>

      {isPending ? null : rows.length === 0 ? (
        <p className="rounded-2xl bg-card py-16 text-center text-sm text-muted-foreground ring-1 ring-border">{t(q || category !== 'all' ? 'products.empty' : 'products.none')}</p>
      ) : view === 'grid' ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
          {rows.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      ) : (
        <ProductTable products={rows} />
      )}
      <Pager page={page} total={total} pageSize={PAGE_SIZE} onChange={setPage} />
    </div>
  )
}
