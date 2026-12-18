import { useQueryClient } from '@tanstack/react-query'
import { ChevronDown, Ellipsis, Plus, Search, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Swatch } from '@/components/swatch'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { deleteJson, patchJson, postJson, type ApiResult } from '@/lib/api'
import { yuan } from '@/lib/format'
import { cn } from '@/lib/utils'
import {
  ITEMS_KEY,
  MARKET_NAMES,
  MARKETS,
  marketLabel,
  useSourcingError,
  useSourcingItems,
  type SourcingColor,
  type SourcingItem,
} from '../../customer/sourcing/data'
import { panel } from '../styles'
import { PageHead, Pick, UnitInput } from '../ui'

const p = 'adminPages.sourcing'
const PAGE_SIZE = 5
const MAX_PHOTOS = 3
const SOURCES = ['market', '1688', 'taobao'] as const
type Source = (typeof SOURCES)[number]
// ponytail: BE에 구매처 칸이 없어 1688·타오바오는 시장 이름에, 상품 링크는 가게번호 칸에 넣는다. 구매처·링크 칸이 생기면 옮긴다
const SOURCE_MARKET: Record<Exclude<Source, 'market'>, string> = { '1688': '1688', taobao: '타오바오' }
const sourceOf = (market: string): Source => (market === '1688' ? '1688' : market === SOURCE_MARKET.taobao ? 'taobao' : 'market')
const CATEGORIES = ['apparel', 'shoes', 'bag', 'goods', 'living', 'etc'] as const
const UNITS = ['ea', 'pcs', 'pair', 'set', 'box'] as const

/** BE에 아직 칸이 없어 저장되지 않는 항목 표시 */
function Pending() {
  const { t } = useTranslation()
  return <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">{t(`${p}.pendingField`)}</span>
}

/** 쪽 번호: 처음·끝·현재 주변만, 건너뛴 곳은 … (시안: ‹ 1 2 3 … 26 ›) */
function pageList(page: number, total: number) {
  const span = page === 1 || page === total ? 2 : 1
  const nums = Array.from({ length: total }, (_, i) => i + 1).filter((n) => n === 1 || n === total || Math.abs(n - page) <= span)
  return nums.flatMap((n, i) => (i > 0 && n - nums[i - 1] > 1 ? (['…', n] as const) : [n]))
}

type Photo = { id: string; url: string }
type Form = {
  id?: string
  code: string
  /** 구매처: 도매시장(시장·가게번호) / 1688·타오바오(상품 링크) */
  source: Source
  /** 시장 이름 (BE에 그대로 저장) */
  market: string
  shop: string
  sizes: string[]
  colors: SourcingColor[]
  price: string
  moq: string
  lead: string
  memo: string
  /** 저장된 사진 (수정 중일 때) */
  photos: Photo[]
  /** 판매 중 여부 (수정할 때 그대로 유지) */
  active: boolean
  /** 새 품목에 올릴 사진. 등록한 뒤 업로드한다 */
  files: { file: File; url: string }[]
}
const EMPTY: Form = { code: '', source: 'market', market: MARKET_NAMES.wanjia, shop: '', sizes: [], colors: [], price: '', moq: '', lead: '', memo: '', active: true, photos: [], files: [] }

function Row({ label, sub, required, children }: { label: string; sub?: string; required?: boolean; children: ReactNode }) {
  return (
    <div className="grid gap-2 border-t py-4 sm:grid-cols-[120px_minmax(0,1fr)] sm:items-center">
      <div>
        <div className="text-sm font-bold">
          {label}
          {required && <span className="ml-0.5 text-destructive">*</span>}
        </div>
        {sub && <div className="text-xs text-muted-foreground">{sub}</div>}
      </div>
      <div>{children}</div>
    </div>
  )
}

function Chip({ active, onClick, children, onRemove, removeLabel }: { active?: boolean; onClick?: () => void; children: ReactNode; onRemove?: () => void; removeLabel?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-[13px] font-semibold',
        active ? 'border-primary bg-primary-soft text-primary' : 'bg-card text-foreground/80',
      )}
    >
      {onClick ? (
        <button type="button" onClick={onClick} aria-pressed={active}>
          {children}
        </button>
      ) : (
        children
      )}
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={removeLabel} className="hover:text-destructive">
          <X className="size-3.5" />
        </button>
      )}
    </span>
  )
}

/** 옵션 이름 (사이즈·컬러). 옵션 종류 고르기는 BE에 칸이 생기면 붙인다 */
function OptionName({ children }: { children: ReactNode }) {
  return (
    <span className="mr-1 inline-flex h-9 w-28 items-center justify-between rounded-lg border bg-card px-3 text-[13px]">
      {children}
      <ChevronDown className="size-3.5 text-muted-foreground" />
    </span>
  )
}

const upload = (productId: string, file: File) => {
  const body = new FormData()
  body.append('file', file)
  return postJson<Photo>(`/api/admin/purchase/products/${productId}/images`, body)
}

/** 왼쪽: 품목 등록·수정 폼 */
function ItemForm({ form, setForm, onReset }: { form: Form; setForm: (f: Form) => void; onReset: () => void }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const onError = useSourcingError()
  const [sizeInput, setSizeInput] = useState('')
  const [colorName, setColorName] = useState('')
  const [colorHex, setColorHex] = useState('#1f2430')
  const [busy, setBusy] = useState(false)
  const editing = !!form.id
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm({ ...form, [k]: v })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ITEMS_KEY })
  /** 실패하면 문구를 띄우고 null */
  const call = async <T,>(req: Promise<ApiResult<T>>) => {
    const res = await req
    if (res.ok) return res.data
    onError(new Error(res.code))
    return null
  }

  // "S, M, L"처럼 여러 개를 한 번에 넣을 수 있다
  const addSize = () => {
    const added = sizeInput.toUpperCase().split(/[\s,]+/).filter((v) => v && !form.sizes.includes(v))
    if (added.length) set('sizes', [...form.sizes, ...new Set(added)])
    setSizeInput('')
  }
  const addColor = () => {
    const name = colorName.trim()
    if (!name || form.colors.some((c) => c.name === name)) return
    set('colors', [...form.colors, { name, hex: colorHex }])
    setColorName('')
  }

  // 수정 중인 품목은 사진을 바로 올리고 지운다. 새 품목은 등록할 때 함께 올린다
  const addPhoto = async (file: File) => {
    if (!editing) return set('files', [...form.files, { file, url: URL.createObjectURL(file) }])
    setBusy(true)
    const photo = await call(upload(form.id!, file))
    setBusy(false)
    if (photo) {
      set('photos', [...form.photos, photo])
      refresh()
    }
  }
  const removePhoto = async (i: number) => {
    if (!editing) return set('files', form.files.filter((_, n) => n !== i))
    const photo = form.photos[i]
    if (await call(deleteJson(`/api/admin/purchase/products/${form.id}/images/${photo.id}`)) === null) return
    set('photos', form.photos.filter((x) => x.id !== photo.id))
    refresh()
  }
  const shown = editing ? form.photos.map((x) => x.url) : form.files.map((x) => x.url)

  const submit = async (asNew: boolean) => {
    const price = Number(form.price)
    if (!form.code.trim() || !form.shop.trim() || !form.sizes.length || !form.colors.length || !price) {
      return toast.error(t(`${p}.required`))
    }
    const body = {
      market: form.source === 'market' ? form.market : SOURCE_MARKET[form.source],
      shopNumber: form.shop.trim(),
      productNumber: form.code.trim(),
      unitPrice: price.toFixed(2),
      sizes: form.sizes,
      colors: form.colors,
      moq: Number(form.moq) || 1,
      leadTime: form.lead.trim() || null,
      memo: form.memo.trim() || null,
    }
    setBusy(true)
    const saved = asNew || !form.id
      ? await call(postJson<{ id: string }>('/api/admin/purchase/products', { ...body, active: form.active }))
      : // BE PATCH는 빠진 moq·active를 기본값(1·판매 중)으로 덮어쓴다. 현재 값을 항상 같이 보낸다
        await call(patchJson<{ id: string }>(`/api/admin/purchase/products/${form.id}`, { ...body, active: form.active }))
    // 새 품목 사진은 등록된 다음 순서대로 올린다 (첫 장이 대표)
    if (saved && (asNew || !form.id)) for (const f of form.files) await call(upload(saved.id, f.file))
    setBusy(false)
    if (!saved) return
    await refresh()
    toast.success(t(asNew ? `${p}.registered` : `${p}.updated`, { code: body.productNumber }))
    onReset()
  }

  const marketOptions = [...new Set([...MARKETS.map((m) => MARKET_NAMES[m]), form.market])].map((name) => ({ value: name, label: marketLabel(t, name) }))

  return (
    <section className={cn(panel, 'p-5', editing && 'ring-2 ring-primary')}>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-bold">{t(`${p}.formTitle`)}</h2>
        {editing && <Badge variant="info">{t(`${p}.editing`, { code: form.code })}</Badge>}
      </div>

      <Row label={t(`${p}.customer`)} sub={t(`${p}.customerSub`)} required>
        <div className="flex flex-wrap items-center gap-2">
          <Input className="h-10 w-56" disabled placeholder={t(`${p}.allCustomers`)} aria-label={t(`${p}.customer`)} />
          <Pending />
        </div>
      </Row>
      <Row label={t(`${p}.category`)} required>
        <div className="flex flex-wrap items-center gap-1.5 opacity-60">
          {CATEGORIES.map((c) => (
            <span key={c} className="rounded-lg border px-3 py-1.5 text-[13px]">{t(`${p}.categories.${c}`)}</span>
          ))}
          <Pending />
        </div>
      </Row>

      <Row label={t(`${p}.photos`)} sub={t(`${p}.photosHint`)}>
        <div className="flex flex-wrap gap-2">
          {shown.map((url, i) => (
            <div key={url} className="relative size-24 overflow-hidden rounded-xl bg-muted">
              <img src={url} alt={t(`${p}.photoN`, { n: i + 1 })} className="size-full object-cover" />
              {i === 0 && <span className="absolute top-1.5 left-1.5 rounded bg-foreground px-1.5 py-0.5 text-[10px] font-bold text-background">{t(`${p}.cover`)}</span>}
              <button
                type="button"
                aria-label={t(`${p}.removePhoto`)}
                onClick={() => removePhoto(i)}
                className="absolute top-1.5 right-1.5 rounded-full bg-foreground/60 p-0.5 text-background hover:bg-foreground"
              >
                <X className="size-3" />
              </button>
            </div>
          ))}
          {Array.from({ length: MAX_PHOTOS - shown.length }, (_, n) => (
            <label
              key={`slot-${n}`}
              className={cn(
                'flex size-24 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl border border-dashed text-primary hover:bg-muted/50',
                n === 0 && 'border-solid bg-muted/60',
              )}
            >
              <Plus className="size-4" />
              {n === 0 && (
                <>
                  <span className="text-[11px] font-semibold">{t(`${p}.addPhoto`)}</span>
                  <span className="text-[10px] text-muted-foreground">{t(`${p}.dropHint`)}</span>
                </>
              )}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label={t(`${p}.addPhoto`)}
                className="sr-only"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file) addPhoto(file)
                  e.target.value = ''
                }}
              />
            </label>
          ))}
        </div>
      </Row>

      <Row label={t(`${p}.source`)} required>
        <div className="space-y-2">
          <div role="radiogroup" className="inline-flex rounded-lg bg-muted p-1">
            {SOURCES.map((v) => (
              <button
                key={v}
                type="button"
                role="radio"
                aria-checked={form.source === v}
                onClick={() => set('source', v)}
                className={cn('rounded-md px-4 py-1.5 text-[13px] font-semibold', form.source === v ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground')}
              >
                {t(`${p}.sources.${v}`)}
              </button>
            ))}
          </div>
          <div className="space-y-2 rounded-xl border bg-muted/40 p-3">
            {form.source === 'market' ? (
              <>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Pick label={t(`${p}.market`)} value={form.market} onChange={(v) => set('market', v)} options={marketOptions} />
                  <div className="relative">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[13px] text-muted-foreground">{t(`${p}.shop`)}</span>
                    <Input className="h-10 text-right font-bold" value={form.shop} onChange={(e) => set('shop', e.target.value)} placeholder="3F221" aria-label={t(`${p}.shop`)} />
                  </div>
                </div>
                <div className="relative">
                  <Input className="h-10" disabled placeholder={t(`${p}.shopMemo`)} aria-label={t(`${p}.shopMemo`)} />
                  <span className="absolute top-1/2 right-2 -translate-y-1/2"><Pending /></span>
                </div>
              </>
            ) : (
              <Input className="h-10" type="url" value={form.shop} onChange={(e) => set('shop', e.target.value)} placeholder={t(`${p}.linkPlaceholder`)} aria-label={t(`${p}.link`)} />
            )}
            <p className="text-xs text-muted-foreground">{t(`${p}.sourceHint`)}</p>
          </div>
        </div>
      </Row>
      <Row label={t(`${p}.codeName`)} required>
        <div className="grid gap-2 sm:grid-cols-[160px_minmax(0,1fr)]">
          <Input className="h-10 font-bold" value={form.code} onChange={(e) => set('code', e.target.value)} placeholder="22001#" aria-label={t(`${p}.code`)} />
          <div className="relative">
            <Input className="h-10" disabled placeholder={t(`${p}.name`)} aria-label={t(`${p}.name`)} />
            <span className="absolute top-1/2 right-2 -translate-y-1/2"><Pending /></span>
          </div>
        </div>
      </Row>
      <Row label={t(`${p}.options`)} sub={t(`${p}.optionsSub`)} required>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <OptionName>{t(`${p}.sizes`)}</OptionName>
            {form.sizes.map((v) => (
              <Chip key={v} removeLabel={t(`${p}.removeColor`, { name: v })} onRemove={() => set('sizes', form.sizes.filter((x) => x !== v))}>{v}</Chip>
            ))}
            <form onSubmit={(e) => { e.preventDefault(); addSize() }}>
              <Input className="h-9 w-24 border-dashed" value={sizeInput} onChange={(e) => setSizeInput(e.target.value)} onBlur={addSize} placeholder={t(`${p}.addValue`)} aria-label={t(`${p}.sizes`)} title={t(`${p}.sizeHint`)} />
            </form>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <OptionName>{t(`${p}.colors`)}</OptionName>
            {form.colors.map((c) => (
              <Chip key={c.name} removeLabel={t(`${p}.removeColor`, { name: c.name })} onRemove={() => set('colors', form.colors.filter((x) => x.name !== c.name))}>
                <Swatch hex={c.hex} /> {c.name}
              </Chip>
            ))}
            <form onSubmit={(e) => { e.preventDefault(); addColor() }} className="flex items-center gap-1">
              <input type="color" value={colorHex} onChange={(e) => setColorHex(e.target.value)} aria-label={t(`${p}.colorPick`)} className="size-9 cursor-pointer rounded-lg border bg-card p-1" />
              <Input className="h-9 w-24 border-dashed" value={colorName} onChange={(e) => setColorName(e.target.value)} placeholder={t(`${p}.addValue`)} aria-label={t(`${p}.colorName`)} />
            </form>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <button type="button" disabled className="h-9 rounded-lg border border-dashed px-3 text-[13px] text-muted-foreground">{t(`${p}.addOption`)}</button>
              <Pending />
            </span>
            {form.sizes.length > 0 && form.colors.length > 0 && (
              <span className="text-xs text-muted-foreground">
                {t(`${p}.combosPre`)}
                <b className="text-primary">{t(`${p}.combosCount`, { count: form.sizes.length * form.colors.length })}</b>
                {t(`${p}.combosPost`, { sizes: form.sizes.length, colors: form.colors.length })}
              </span>
            )}
          </div>
        </div>
      </Row>
      <Row label={t(`${p}.unit`)} required>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-muted p-1 opacity-60">
            {UNITS.map((u) => (
              <span key={u} className={cn('rounded-md px-3 py-1.5 text-[13px] font-semibold', u === 'pcs' ? 'bg-card text-primary' : 'text-muted-foreground')}>{t(`${p}.units.${u}`)}</span>
            ))}
          </div>
          <span className="text-xs text-muted-foreground">{t(`${p}.unitHint`)}</span>
          <Pending />
        </div>
      </Row>
      <Row label={t(`${p}.price`)} sub={t(`${p}.priceSub`)} required>
        <div className="flex items-center gap-2">
          <UnitInput className="w-40" before="¥" inputMode="decimal" value={form.price} onChange={(e) => set('price', e.target.value.replace(/[^\d.]/g, ''))} aria-label={t(`${p}.price`)} />
          <span className="text-sm text-muted-foreground">{t(`${p}.pricePer`)}</span>
        </div>
      </Row>
      <Row label={t(`${p}.moqLead`)} sub={t(`${p}.optional`)}>
        <div className="grid gap-2 sm:grid-cols-2">
          <Input className="h-10" inputMode="numeric" value={form.moq} onChange={(e) => set('moq', e.target.value.replace(/\D/g, ''))} placeholder={t(`${p}.moqPlaceholder`)} aria-label="MOQ" />
          <Input className="h-10" value={form.lead} onChange={(e) => set('lead', e.target.value)} placeholder={t(`${p}.leadPlaceholder`)} aria-label={t(`${p}.moqLead`)} />
        </div>
      </Row>
      <Row label={t(`${p}.status`)}>
        <div role="radiogroup" className="flex gap-5 text-[13px]">
          {([true, false] as const).map((v) => (
            <label key={String(v)} className="flex items-center gap-1.5">
              <input type="radio" className="accent-primary" checked={form.active === v} onChange={() => set('active', v)} />
              {t(`${p}.statuses.${v ? 'on' : 'off'}`)}
            </label>
          ))}
        </div>
      </Row>
      <Row label={t(`${p}.memo`)} sub={t(`${p}.memoSub`)}>
        <Input className="h-10" value={form.memo} onChange={(e) => set('memo', e.target.value)} placeholder={t(`${p}.memoPlaceholder`)} />
      </Row>

      <div className="grid grid-cols-3 gap-2 border-t pt-4">
        <Button variant="outline" className="h-12" onClick={onReset}>{t('adminPages.cancel')}</Button>
        <Button variant="outline" className="h-12" disabled={!editing || busy} onClick={() => submit(false)}>{t(`${p}.saveEdit`)}</Button>
        <Button className="h-12 font-bold" disabled={busy} onClick={() => submit(true)}>{t(`${p}.register`)}</Button>
      </div>
    </section>
  )
}

/** 사입 품목 등록: 왼쪽 등록 폼, 오른쪽 등록된 품목(고객 사입 화면에 그대로 공개) */
export default function SourcingItems() {
  const { t } = useTranslation()
  const { data: items = [] } = useSourcingItems(true)
  const [form, setForm] = useState<Form>(EMPTY)
  const [query, setQuery] = useState('')
  const [market, setMarket] = useState<string>('all')
  const [page, setPage] = useState(1)

  const q = query.trim().toLowerCase()
  const rows = items.filter((i) => (market === 'all' || i.market === market) && (!q || [i.code, i.shop, i.market].some((v) => v.toLowerCase().includes(q))))
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const shown = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
  const edit = (i: SourcingItem) =>
    setForm({ id: i.id, code: i.code, source: sourceOf(i.market), market: sourceOf(i.market) === 'market' ? i.market : MARKET_NAMES.wanjia, shop: i.shop, sizes: i.sizes, colors: i.colors, price: String(i.price), moq: String(i.moq), lead: i.lead ?? '', memo: i.memo ?? '', active: i.active, photos: i.photos, files: [] })

  return (
    <div>
      <PageHead
        title={t(`${p}.title`)}
        desc={t(`${p}.desc`)}
        actions={<Button variant="outline" onClick={() => toast(t('common.comingSoon'))}>{t(`${p}.excel`)}</Button>}
      />
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <ItemForm key={form.id ?? 'new'} form={form} setForm={setForm} onReset={() => setForm(EMPTY)} />

        <section className={cn(panel, 'p-5')}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-base font-bold">
              {t(`${p}.listTitle`)} <span className="text-sm font-normal text-muted-foreground">{t(`${p}.listCount`, { count: items.length })}</span>
            </h2>
            <Badge variant="success">{t(`${p}.public`)}</Badge>
          </div>
          <div className="mb-3 flex flex-wrap gap-2">
            <div className="relative min-w-40 flex-1">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} onChange={(e) => { setQuery(e.target.value); setPage(1) }} placeholder={t(`${p}.searchPlaceholder`)} aria-label={t('adminPages.search')} className="h-10 pl-9" />
            </div>
            {(['all', ...MARKETS] as const).map((m) => {
              const value = m === 'all' ? 'all' : MARKET_NAMES[m]
              return (
                <Chip key={m} active={market === value} onClick={() => { setMarket(value); setPage(1) }}>
                  {m === 'all' ? t('sourcing.all') : t(`sourcing.markets.${m}`)}
                </Chip>
              )
            })}
          </div>
          <ul className="divide-y divide-divider">
            {shown.length === 0 && <li className="py-10 text-center text-sm text-muted-foreground">{t(`${p}.empty`)}</li>}
            {shown.map((i) => {
              const current = form.id === i.id
              return (
                <li key={i.id} className={cn('flex items-center gap-3 py-3', current && '-mx-5 bg-primary-soft/40 px-5 shadow-[inset_3px_0_0_var(--primary)]')}>
                  <div className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-[10px] text-subtle-foreground">
                    {i.photos[0] ? <img src={i.photos[0].url} alt="" className="size-full object-cover" /> : t(`${p}.cover`)}
                    <span className="absolute right-0.5 bottom-0.5 rounded bg-foreground/70 px-1 text-[9px] text-background">{t(`${p}.photoCount`, { count: i.photos.length })}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm">
                      <b className="mr-1.5">{i.code}</b>
                      <span className="text-xs text-muted-foreground">{marketLabel(t, i.market)} · {i.shop}</span>
                      {!i.active && <Badge variant="secondary" className="ml-1.5">{t(`${p}.inactive`)}</Badge>}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {i.colors.map((c) => c.name).join(' · ')} / {i.sizes.join(' ')}
                    </div>
                  </div>
                  <b className="tabular-nums">{yuan(i.price)}</b>
                  <Button size="sm" variant="outline" className={cn(current && 'border-primary text-primary')} onClick={() => edit(i)}>
                    {current ? t(`${p}.editingShort`) : t('adminPages.edit')}
                  </Button>
                  <button type="button" aria-label={t(`${p}.more`)} onClick={() => toast(t('common.comingSoon'))} className="rounded-lg border p-1.5 text-muted-foreground hover:bg-muted">
                    <Ellipsis className="size-4" />
                  </button>
                </li>
              )
            })}
          </ul>
          {pages > 1 && (
            <div className="mt-3 flex items-center justify-center gap-1 text-sm">
              <button type="button" aria-label={t('common.prev')} disabled={page <= 1} onClick={() => setPage(page - 1)} className="size-8 rounded-md text-muted-foreground hover:bg-muted disabled:opacity-40">‹</button>
              {pageList(page, pages).map((n, i) =>
                n === '…' ? (
                  <span key={`gap-${i}`} className="w-6 text-center text-muted-foreground">…</span>
                ) : (
                  <button key={n} type="button" aria-current={page === n ? 'page' : undefined} onClick={() => setPage(n)} className={cn('size-8 rounded-md', page === n ? 'bg-primary-soft font-bold text-primary' : 'text-muted-foreground hover:bg-muted')}>
                    {n}
                  </button>
                ),
              )}
              <button type="button" aria-label={t('common.next')} disabled={page >= pages} onClick={() => setPage(page + 1)} className="size-8 rounded-md text-muted-foreground hover:bg-muted disabled:opacity-40">›</button>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}
