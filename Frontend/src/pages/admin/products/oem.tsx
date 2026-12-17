import { ImageIcon, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { oemProducts, type OemProduct } from '@/mocks/admin-oem'
import { customers } from '@/mocks/admin'
import { factories, findFactory } from '@/mocks/factories'
import { PRODUCT_CATEGORIES } from '@/mocks/products'
import { td, th } from '../styles'
import { PageHead, Panel, Pick, Switch, UnitInput } from '../ui'

const p = 'adminPages.oem'
const ORIGIN_BADGE = { auto: 'info', first: 'purple', manual: 'warning' } as const
const QUALITY_BADGE = { A: 'info', B: 'success', C: 'neutral' } as const
const ALL = 'all'
const EMPTY: OemProduct = {
  id: '', customerId: customers[0].id, name: '', category: 'apparel', factoryId: null, origin: 'manual', unitPrice: null, moq: null, moqUnit: 'pcs',
  avgLeadDays: null, autoLeadDays: null, quality: null, qualityMemo: '', runs: 0, lastMadeAt: null, visible: true, history: [],
}

/** 오른쪽 수정 폼 */
function Editor({ initial, onSave }: { initial: OemProduct; onSave: (v: OemProduct) => void }) {
  const { t } = useTranslation()
  const [f, setF] = useState(initial)
  const set = <K extends keyof OemProduct>(k: K, v: OemProduct[K]) => setF((x) => ({ ...x, [k]: v }))
  const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(/[^\d.]/g, '')))
  const manualLead = f.autoLeadDays !== null && f.avgLeadDays !== f.autoLeadDays
  const row = 'grid gap-2 border-b border-divider py-4 sm:grid-cols-[90px_minmax(0,1fr)]'
  const label = 'text-[13px] font-semibold'

  return (
    <Panel
      title={t(initial.id ? `${p}.edit` : `${p}.add`)}
      action={initial.id && <Badge variant={ORIGIN_BADGE[initial.origin]}>{t(`${p}.origins.${initial.origin}`)}{initial.history[0] && ` · ${initial.history[0].orderId}`}</Badge>}
      className="self-start"
    >
      <div className={row}>
        <span className={label}>{t(`${p}.fields.customer`)}</span>
        <Pick label={t(`${p}.fields.customer`)} value={f.customerId} onChange={(v) => set('customerId', v)} options={customers.map((c) => ({ value: c.id, label: c.name }))} />
      </div>
      <div className={row}>
        <span className={label}>{t(`${p}.fields.photos`)}</span>
        {/* ponytail: 사진 올리기는 제작상품 API(파일 저장)가 생기면 붙인다 */}
        <div className="flex gap-2">
          {[0, 1, 2].map((n) => (
            <div key={n} className={cn('flex size-16 items-center justify-center rounded-lg border text-[11px] text-subtle-foreground', n === 0 ? 'bg-muted' : 'border-dashed')}>
              {n === 0 ? t(`${p}.mainPhoto`) : <Plus className="size-4" />}
            </div>
          ))}
        </div>
      </div>
      <div className={row}>
        <span className={label}>{t(`${p}.fields.name`)}</span>
        <Input className="h-10" value={f.name} onChange={(e) => set('name', e.target.value)} />
      </div>
      <div className={row}>
        <span className={label}>{t(`${p}.fields.categoryFactory`)}</span>
        <div className="grid grid-cols-2 gap-2">
          <Pick label={t(`${p}.fields.category`)} value={f.category} onChange={(v) => set('category', v as OemProduct['category'])} options={PRODUCT_CATEGORIES.map((c) => ({ value: c, label: t(`products.categories.${c}`) }))} />
          <Pick label={t(`${p}.fields.factory`)} value={f.factoryId} placeholder={t(`${p}.noFactory`)} onChange={(v) => set('factoryId', v)} options={factories.map((x) => ({ value: x.id, label: x.name }))} />
        </div>
      </div>
      <div className={row}>
        <span className={label}>
          {t(`${p}.fields.priceMoq`)}
          <span className="block text-[11px] font-normal text-muted-foreground">{t(`${p}.recentBasis`)}</span>
        </span>
        <div className="grid grid-cols-2 gap-2">
          <UnitInput before="¥" inputMode="decimal" value={f.unitPrice ?? ''} onChange={(e) => set('unitPrice', num(e.target.value))} aria-label={t(`${p}.cols.price`)} />
          <UnitInput after={t(`adminPages.sourcing.units.${f.moqUnit}`)} inputMode="numeric" value={f.moq ?? ''} onChange={(e) => set('moq', num(e.target.value))} placeholder="MOQ" aria-label="MOQ" />
        </div>
      </div>
      <div className={row}>
        <span className={label}>
          {t(`${p}.fields.lead`)}
          <span className="block text-[11px] font-normal text-muted-foreground">{t(`${p}.autoCalc`)}</span>
        </span>
        <div className="flex items-center gap-3">
          <UnitInput className="w-32" after={t(`${p}.daysUnit`)} inputMode="numeric" value={f.avgLeadDays ?? ''} onChange={(e) => set('avgLeadDays', num(e.target.value))} aria-label={t(`${p}.fields.lead`)} />
          {manualLead && (
            <span className="flex items-center gap-1 text-xs text-warning">
              <Pencil className="size-3" />
              {t(`${p}.manualLead`, { days: f.autoLeadDays })}
            </span>
          )}
        </div>
      </div>
      <div className={row}>
        <span className={label}>{t(`${p}.fields.quality`)}</span>
        <div className="space-y-2">
          <div className="flex gap-2">
            {(['A', 'B', 'C'] as const).map((q) => (
              <button
                key={q}
                type="button"
                aria-pressed={f.quality === q}
                onClick={() => set('quality', q)}
                className={cn('h-9 rounded-lg border px-3 text-[13px] font-semibold', f.quality === q ? 'border-primary bg-primary-soft text-primary' : 'hover:bg-muted')}
              >
                {t(`${p}.quality.${q}`)}
              </button>
            ))}
          </div>
          <Input className="h-10" value={f.qualityMemo} onChange={(e) => set('qualityMemo', e.target.value)} placeholder={t(`${p}.qualityMemo`)} />
        </div>
      </div>
      <div className={row}>
        <span className={label}>{t(`${p}.fields.visible`)}</span>
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <Switch checked={f.visible} onChange={(v) => set('visible', v)} label={t(`${p}.fields.visible`)} />
          {t(`${p}.visibleHint`)}
        </label>
      </div>
      {f.history.length > 0 && (
        <div className={row}>
          <span className={label}>
            {t(`${p}.fields.history`)}
            <span className="block text-[11px] font-normal text-muted-foreground">{t(`${p}.runs`, { count: f.runs })}</span>
          </span>
          <ul className="divide-y divide-divider">
            {f.history.map((h) => (
              <li key={h.orderId} className="flex items-center justify-between py-2 text-[13px]">
                <span>
                  <b className="text-primary">{h.orderId}</b>
                  <span className="block text-xs text-muted-foreground">{t('units.pcs', { qty: h.qty.toLocaleString('ko-KR') })} · {h.state}</span>
                </span>
                <span className="tabular-nums">{h.date}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button variant="outline" className="h-11" onClick={() => onSave({ ...f, visible: false })}>{t(`${p}.hide`)}</Button>
        <Button className="h-11 font-bold" disabled={!f.name.trim()} onClick={() => onSave(f)}>{t(`${p}.save`)}</Button>
      </div>
    </Panel>
  )
}

/** 상품관리 › 제작상품(OEM): 생산 오더를 확인 완료하면 자동 등록되고, 여기서 직접 추가·수정한다 */
export default function OemProducts() {
  const { t } = useTranslation()
  // ponytail: 화면 안에서만 바뀐다. 제작상품 API가 생기면 서버에 저장
  const [list, setList] = useState(oemProducts)
  const [editing, setEditing] = useState<OemProduct>(oemProducts[0])
  const [query, setQuery] = useState('')
  const [customer, setCustomer] = useState(ALL)
  const [factory, setFactory] = useState(ALL)
  const [origin, setOrigin] = useState(ALL)

  const q = query.trim().toLowerCase()
  const rows = list.filter(
    (o) =>
      (customer === ALL || o.customerId === customer) &&
      (factory === ALL || o.factoryId === factory) &&
      (origin === ALL || o.origin === origin) &&
      (!q || [o.name, findFactory(o.factoryId ?? '')?.name, ...o.history.map((h) => h.orderId)].some((v) => v?.toLowerCase().includes(q))),
  )
  const groups = customers.map((c) => ({ c, items: rows.filter((o) => o.customerId === c.id) })).filter((g) => g.items.length)

  const save = (v: OemProduct) => {
    const saved = v.id ? v : { ...v, id: `o${Date.now()}` }
    setList((l) => (v.id ? l.map((x) => (x.id === v.id ? saved : x)) : [...l, saved]))
    setEditing(saved)
    toast.success(t(saved.visible ? `${p}.saved` : `${p}.hidden`))
  }
  const toggle = (o: OemProduct, visible: boolean) => setList((l) => l.map((x) => (x.id === o.id ? { ...x, visible } : x)))
  const dash = <span className="text-subtle-foreground">-</span>

  return (
    <div>
      <PageHead
        title={t(`${p}.title`)}
        desc={t(`${p}.desc`)}
        actions={<Button className="font-bold" onClick={() => setEditing({ ...EMPTY })}><Plus /> {t(`${p}.add`)}</Button>}
      />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(360px,1fr)]">
        <Panel title={<>{t(`${p}.listTitle`)} <span className="text-[13px] font-normal text-muted-foreground">{t(`${p}.count`, { count: list.length })}</span></>}>
          <div className="mb-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_repeat(3,130px)]">
            <Input className="h-10" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t(`${p}.searchPlaceholder`)} aria-label={t(`${p}.searchPlaceholder`)} />
            <Pick label={t(`${p}.allCustomers`)} value={customer} onChange={setCustomer} options={[{ value: ALL, label: t(`${p}.allCustomers`) }, ...customers.map((c) => ({ value: c.id, label: c.name }))]} />
            <Pick label={t(`${p}.allFactories`)} value={factory} onChange={setFactory} options={[{ value: ALL, label: t(`${p}.allFactories`) }, ...factories.map((f) => ({ value: f.id, label: f.name }))]} />
            <Pick label={t(`${p}.allOrigins`)} value={origin} onChange={setOrigin} options={[{ value: ALL, label: t(`${p}.allOrigins`) }, ...(['auto', 'first', 'manual'] as const).map((o) => ({ value: o, label: t(`${p}.origins.${o}`) }))]} />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead>
                <tr className="bg-muted/40">
                  {(['product', 'origin', 'price', 'moq', 'lead', 'quality', 'runs', 'recent', 'visible'] as const).map((c) => (
                    <th key={c} className={cn(th, ['price', 'moq', 'lead', 'runs'].includes(c) && 'text-right')}>{t(`${p}.cols.${c}`)}</th>
                  ))}
                </tr>
              </thead>
              {groups.map(({ c, items }) => (
                <tbody key={c.id}>
                  <tr className="border-b bg-muted/30">
                    <td colSpan={9} className="px-3 py-2 text-[13px] font-bold">
                      {c.name} <span className="text-xs font-normal text-muted-foreground">{t(`${p}.groupCount`, { count: items.length })}</span>
                    </td>
                  </tr>
                  {items.map((o) => (
                    <tr
                      key={o.id}
                      onClick={() => setEditing(o)}
                      className={cn('cursor-pointer border-b border-divider hover:bg-muted/40', editing.id === o.id && 'bg-primary-soft/40 shadow-[inset_3px_0_0_var(--primary)]')}
                    >
                      <td className={td}>
                        <div className="flex items-center gap-2.5">
                          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-subtle-foreground"><ImageIcon className="size-4" /></span>
                          <span>
                            <b className="block text-[13px]">{o.name}</b>
                            <span className="text-xs text-muted-foreground">
                              {t(`products.categories.${o.category}`)} · {o.factoryId ? findFactory(o.factoryId)?.name : t(`${p}.noFactory`)}
                            </span>
                          </span>
                        </div>
                      </td>
                      <td className={td}><Badge variant={ORIGIN_BADGE[o.origin]}>{t(`${p}.origins.${o.origin}`)}</Badge></td>
                      <td className={cn(td, 'text-right tabular-nums')}>{o.unitPrice === null ? dash : `¥${o.unitPrice}`}</td>
                      <td className={cn(td, 'text-right tabular-nums')}>{o.moq === null ? dash : t(o.moqUnit === 'pcs' ? 'units.pcs' : 'units.ea', { qty: o.moq.toLocaleString('ko-KR') })}</td>
                      <td className={cn(td, 'text-right tabular-nums')}>{o.avgLeadDays === null ? dash : t('units.days', { count: o.avgLeadDays })}</td>
                      <td className={td}>{o.quality ? <Badge variant={QUALITY_BADGE[o.quality]}>{t(`${p}.quality.${o.quality}`)}</Badge> : dash}</td>
                      <td className={cn(td, 'text-right tabular-nums')}>{t('units.times', { count: o.runs })}</td>
                      <td className={cn(td, 'tabular-nums', !o.lastMadeAt && 'text-subtle-foreground')}>{o.lastMadeAt ?? t(`${p}.inProduction`)}</td>
                      <td className={td} onClick={(e) => e.stopPropagation()}>
                        <Switch checked={o.visible} onChange={(v) => toggle(o, v)} label={t(`${p}.cols.visible`)} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
          <p className="mt-4 rounded-lg bg-accent/60 px-4 py-3 text-xs leading-relaxed text-muted-foreground">{t(`${p}.howItWorks`)}</p>
        </Panel>
        <Editor key={editing.id || 'new'} initial={editing} onSave={save} />
      </div>
    </div>
  )
}
