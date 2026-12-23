import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { Download, Ellipsis, Search, X } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { FieldError } from '@/components/form/field'
import { PhotoGrid } from '@/components/photo-grid'
import { Swatch } from '@/components/swatch'
import { Thumb } from '@/components/thumb'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select'
import { deleteJson, patchJson, postJson, type ApiResult } from '@/lib/api'
import { download } from '@/lib/download'
import { yuan } from '@/lib/format'
import { COLORS, SIZES } from '@/lib/options'
import { useDebounced, usePage } from '@/lib/hooks'
import { cn } from '@/lib/utils'
import {
  ITEMS_KEY,
  MARKET_NAMES,
  MARKETS,
  marketLabel,
  useSourcingError,
  useSourcingItems,
  type OptionGroup,
  type PurchaseSource,
  type SourcingItem,
} from '../../customer/sourcing/data'
import { useCustomerList } from '../customers/data'
import { itemSchema, type ItemForm as Form } from '../schema'
import { panel } from '../styles'
import { FormPick, PageHead, UnitInput } from '../ui'

const p = 'adminPages.sourcing'
const PAGE_SIZE = 5
const ALL = 'all'
const SOURCES = ['market', '1688', 'taobao'] as const satisfies PurchaseSource[]
const CATEGORIES = ['apparel', 'shoes', 'bag', 'goods', 'living', 'etc'] as const
const UNITS = ['ea', 'pcs', 'pair', 'set', 'box'] as const
/** 판매중 / 품절(보이지만 담기 막힘) / 판매 중지(숨김) */
const STATUSES = ['on', 'soldOut', 'off'] as const
const MAX_GROUPS = 8
/** GET: 빈 양식, POST: 일괄 등록 */
const EXCEL_URL = '/api/admin/purchase/products/import'
const sizesOf = (category: string | null) => SIZES[category as keyof typeof SIZES] ?? []
// 예전에는 BE에 구매처 칸이 없어 1688·타오바오를 시장 이름에, 링크를 가게번호에 넣었다. 그렇게 저장된 품목도 바르게 읽는다
const legacySource = (i: SourcingItem): PurchaseSource => (i.source !== 'market' ? i.source : i.market === '1688' ? '1688' : i.market === '타오바오' ? 'taobao' : 'market')

/** 쪽 번호: 처음·끝·현재 주변만, 건너뛴 곳은 … (시안: ‹ 1 2 3 … 26 ›) */
function pageList(page: number, total: number) {
  const span = page === 1 || page === total ? 2 : 1
  const nums = Array.from({ length: total }, (_, i) => i + 1).filter((n) => n === 1 || n === total || Math.abs(n - page) <= span)
  return nums.flatMap((n, i) => (i > 0 && n - nums[i - 1] > 1 ? (['…', n] as const) : [n]))
}

type Photo = { id: string; url: string }
const EMPTY: Form = {
  accountIds: [], category: null, code: '', name: '', source: 'market', market: MARKET_NAMES.wanjia, shop: '', url: '', shopMemo: '',
  sizes: [], colors: [], groups: [], unit: 'pcs', boxQuantity: '', price: '', moq: '', lead: '', memo: '', status: 'on', photos: [], files: [],
}
const toForm = (i: SourcingItem): Form => {
  const source = legacySource(i)
  const legacy = source !== 'market' && i.source === 'market'
  return {
    id: i.id, accountIds: i.accountIds, category: i.category ?? null, code: i.code, name: i.name ?? '', source,
    market: source === 'market' ? i.market : MARKET_NAMES.wanjia, shop: source === 'market' ? i.shop : '', url: i.url ?? (legacy ? i.shop : ''),
    shopMemo: i.shopMemo ?? '', sizes: i.sizes, colors: i.colors, groups: i.optionGroups, unit: i.saleUnit, boxQuantity: i.boxQuantity?.toString() ?? '',
    price: String(i.price), moq: String(i.moq), lead: i.lead ?? '', memo: i.memo ?? '', status: !i.active ? 'off' : i.soldOut ? 'soldOut' : 'on', photos: i.photos, files: [],
  }
}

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
        active ? 'border-primary bg-primary-soft text-accent-foreground' : 'bg-card text-foreground/80',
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

/** 사이즈·컬러 고르기: 자주 쓰는 값을 여러 개 고른다. 목록에 없는 값은 옆 칸에 직접 넣는다 */
function OptionPick({ label, value, onChange, options }: { label: string; value: string[]; onChange: (v: string[]) => void; options: { value: string; icon?: ReactNode }[] }) {
  const { t } = useTranslation()
  return (
    <Select multiple value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="mr-1 w-28 bg-card px-3 text-[13px] data-[size=default]:h-9">{label}</SelectTrigger>
      <SelectContent alignItemWithTrigger={false} align="start" className="max-h-72">
        {options.length === 0 && <p className="px-2 py-1.5 text-sm text-muted-foreground">{t(`${p}.categoryFirst`)}</p>}
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value} className="py-1.5">{o.icon}{o.value}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** "S, M, L"처럼 쉼표·공백으로 여러 값을 한 번에 넣는 칸 */
function ValueInput({ onAdd, label, upper }: { onAdd: (values: string[]) => void; label: string; upper?: boolean }) {
  const { t } = useTranslation()
  const [v, setV] = useState('')
  const add = () => {
    const values = (upper ? v.toUpperCase() : v).split(/[\s,]+/).filter(Boolean)
    if (values.length) onAdd([...new Set(values)])
    setV('')
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); add() }}>
      <Input className="h-9 w-24 border-dashed" value={v} onChange={(e) => setV(e.target.value)} onBlur={add} placeholder={t(`${p}.addValue`)} aria-label={label} title={t(`${p}.sizeHint`)} />
    </form>
  )
}

const upload = (productId: string, file: File) => {
  const body = new FormData()
  body.append('file', file)
  return postJson<Photo>(`/api/admin/purchase/products/${productId}/images`, body)
}

/** 오른쪽: 품목 등록·수정 폼 */
function ItemForm({ initial, onReset }: { initial: Form; onReset: () => void }) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const onError = useSourcingError()
  const customers = useCustomerList()
  const [colorName, setColorName] = useState('')
  const [colorHex, setColorHex] = useState('#1f2430')
  const { control, setValue, handleSubmit, register, formState: { errors, isSubmitted, isSubmitting } } = useForm<Form>({ resolver: zodResolver(itemSchema), defaultValues: initial })
  const form = useWatch({ control }) as Form
  const [uploading, setUploading] = useState(false)
  const busy = uploading || isSubmitting
  const editing = !!form.id
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setValue(k, v as never, { shouldValidate: isSubmitted })
  const refresh = () => queryClient.invalidateQueries({ queryKey: ITEMS_KEY })
  /** 실패하면 문구를 띄우고 null */
  const call = async <T,>(req: Promise<ApiResult<T>>) => {
    const res = await req
    if (res.ok) return res.data
    onError(new Error(res.code))
    return null
  }

  const sizeList = sizesOf(form.category)
  // 카테고리를 바꾸면 이전 카테고리 목록에서 고른 사이즈는 빼고, 직접 넣은 값과 겹치는 값은 남긴다
  const setCategory = (c: string) => {
    const next = sizesOf(c)
    set('category', c)
    set('sizes', form.sizes.filter((s) => next.includes(s) || !sizeList.includes(s)))
  }
  const addSizes = (values: string[]) => set('sizes', [...form.sizes, ...values.filter((v) => !form.sizes.includes(v))])
  const setGroup = (i: number, g: OptionGroup | null) => set('groups', g ? form.groups.map((x, n) => (n === i ? g : x)) : form.groups.filter((_, n) => n !== i))
  const addColor = () => {
    const name = colorName.trim()
    if (!name || form.colors.some((c) => c.name === name)) return
    set('colors', [...form.colors, { name, hex: colorHex }])
    setColorName('')
  }

  // 수정 중인 품목은 사진을 바로 올리고 지운다. 새 품목은 등록할 때 함께 올린다
  const addPhotos = async (files: File[]) => {
    if (!editing) return set('files', [...form.files, ...files.map((file) => ({ file, url: URL.createObjectURL(file) }))])
    setUploading(true)
    const added = [...form.photos]
    for (const file of files) {
      const photo = await call(upload(form.id!, file))
      if (photo) added.push(photo)
    }
    setUploading(false)
    set('photos', added)
    refresh()
  }
  const removePhoto = async (i: number) => {
    if (!editing) return set('files', form.files.filter((_, n) => n !== i))
    const photo = form.photos[i]
    if (await call(deleteJson(`/api/admin/purchase/products/${form.id}/images/${photo.id}`)) === null) return
    set('photos', form.photos.filter((x) => x.id !== photo.id))
    refresh()
  }
  const shown = (editing ? form.photos.map((x) => x.url) : form.files.map((x) => x.url)).map((src, n) => ({ id: src, src, name: t(`${p}.photoN`, { n: n + 1 }) }))

  const submit = handleSubmit(async (form) => {
    const price = Number(form.price)
    const market = form.source === 'market'
    const groups = form.groups.map((g) => ({ name: g.name.trim(), values: g.values })).filter((g) => g.name && g.values.length)
    const body = {
      visibility: form.accountIds.length ? 'SELECTED' : 'ALL',
      accountIds: form.accountIds.length ? form.accountIds : undefined, // 전체 공개일 때 같이 보내면 BE가 400
      category: form.category,
      productName: form.name || null,
      source: form.source,
      // 시장이면 시장·가게번호, 온라인이면 링크만 (반대쪽은 비운다)
      market: market ? form.market : undefined,
      shopNumber: market ? form.shop : undefined,
      productUrl: market ? null : form.url,
      shopMemo: form.shopMemo || null,
      saleUnit: form.unit,
      boxQuantity: form.unit === 'box' ? Number(form.boxQuantity) : null,
      optionGroups: groups,
      soldOut: form.status === 'soldOut',
      productNumber: form.code,
      unitPrice: price.toFixed(2),
      sizes: form.sizes,
      colors: form.colors,
      moq: Number(form.moq) || 1,
      leadTime: form.lead || null,
      memo: form.memo || null,
    }
    const saved = !form.id
      ? await call(postJson<{ id: string }>('/api/admin/purchase/products', { ...body, active: form.status !== 'off' }))
      : // BE PATCH는 빠진 moq·active를 기본값(1·판매 중)으로 덮어쓴다. 현재 값을 항상 같이 보낸다
        await call(patchJson<{ id: string }>(`/api/admin/purchase/products/${form.id}`, { ...body, active: form.status !== 'off' }))
    // 새 품목 사진은 등록된 다음 순서대로 올린다 (첫 장이 대표)
    if (saved && !form.id) for (const f of form.files) await call(upload(saved.id, f.file))
    if (!saved) return
    await refresh()
    toast.success(t(form.id ? `${p}.updated` : `${p}.registered`, { code: body.productNumber }))
    onReset()
  }, () => toast.error(t('adminPages.validation.check'))) // 폼이 길어 빨간 칸이 화면 밖일 수 있다

  const marketOptions = [...new Set([...MARKETS.map((m) => MARKET_NAMES[m]), form.market])].map((name) => ({ value: name, label: marketLabel(t, name) }))

  return (
    <section className={cn(panel, 'p-5', editing && 'ring-2 ring-primary')}>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-base font-bold">{t(`${p}.formTitle`)}</h2>
        {editing && <Badge variant="info">{t(`${p}.editing`, { code: form.code })}</Badge>}
      </div>

      <Row label={t(`${p}.customer`)} sub={t(`${p}.customerSub`)}>
        <div className="flex flex-wrap items-center gap-1.5">
          {/* 아무도 안 고르면 '전체'에 체크. '전체'를 고르면 고른 화주를 비운다 */}
          <Select
            multiple
            value={form.accountIds.length ? form.accountIds : [ALL]}
            onValueChange={(v) => set('accountIds', v.includes(ALL) && form.accountIds.length ? [] : v.filter((id) => id !== ALL))}
          >
            <SelectTrigger aria-label={t(`${p}.customer`)} className="w-56 bg-card data-[size=default]:h-10">
              {form.accountIds.length ? t(`${p}.customerCount`, { count: form.accountIds.length }) : t(`${p}.allCustomers`)}
            </SelectTrigger>
            <SelectContent alignItemWithTrigger={false} align="start" className="max-h-72">
              <SelectItem value={ALL}>{t(`${p}.allCustomers`)}</SelectItem>
              {customers.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          {form.accountIds.map((id) => {
            const name = customers.find((c) => c.id === id)?.name ?? '-'
            return (
              <Chip key={id} active removeLabel={t(`${p}.removeCustomer`, { name })} onRemove={() => set('accountIds', form.accountIds.filter((x) => x !== id))}>
                {name}
              </Chip>
            )
          })}
        </div>
      </Row>
      <Row label={t(`${p}.category`)} required>
        <div className="flex flex-wrap items-center gap-1.5">
          {CATEGORIES.map((c) => (
            <Chip key={c} active={form.category === c} onClick={() => setCategory(c)}>{t(`${p}.categories.${c}`)}</Chip>
          ))}
        </div>
        <FieldError error={errors.category?.message} className="mt-1.5" />
      </Row>

      <Row label={t(`${p}.photos`)} sub={t(`${p}.photosHint`)}>
        {/* BE 사진 한도: 장당 5MB */}
        <PhotoGrid photos={shown} maxMB={5} busy={busy} onAdd={addPhotos} onRemove={removePhoto} />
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
                  <FormPick control={control} name="market" label={t(`${p}.market`)} options={marketOptions} />
                  <div className="space-y-1.5">
                    <div className="relative">
                      <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[13px] text-muted-foreground">{t(`${p}.shop`)}</span>
                      <Input className="h-10 text-right font-bold" {...register('shop')} aria-invalid={!!errors.shop} placeholder="3F221" aria-label={t(`${p}.shop`)} />
                    </div>
                    <FieldError error={errors.shop?.message} />
                  </div>
                </div>
                <Input className="h-10" maxLength={2000} {...register('shopMemo')} placeholder={t(`${p}.shopMemo`)} aria-label={t(`${p}.shopMemo`)} />
              </>
            ) : (
              <>
                <Input className="h-10" type="url" {...register('url')} aria-invalid={!!errors.url} placeholder={t(`${p}.linkPlaceholder`)} aria-label={t(`${p}.link`)} />
                <FieldError error={errors.url?.message} />
              </>
            )}
            <p className="text-xs text-muted-foreground">{t(`${p}.sourceHint`)}</p>
          </div>
        </div>
      </Row>
      <Row label={t(`${p}.codeName`)} required>
        <div className="grid gap-2 sm:grid-cols-[160px_minmax(0,1fr)]">
          <Input className="h-10 font-bold" maxLength={100} {...register('code')} aria-invalid={!!errors.code} placeholder="22001#" aria-label={t(`${p}.code`)} />
          <Input className="h-10" maxLength={100} {...register('name')} placeholder={t(`${p}.name`)} aria-label={t(`${p}.name`)} />
        </div>
        <FieldError error={errors.code?.message} className="mt-1.5" />
      </Row>
      <Row label={t(`${p}.options`)} sub={t(`${p}.optionsSub`)} required>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <OptionPick
              label={t(`${p}.sizes`)}
              value={form.sizes}
              // 고른 순서와 상관없이 작은 사이즈부터. 직접 넣은 값은 뒤에
              onChange={(v) => set('sizes', [...sizeList.filter((s) => v.includes(s)), ...v.filter((s) => !sizeList.includes(s))])}
              options={sizeList.map((s) => ({ value: s }))}
            />
            {form.sizes.map((v) => (
              <Chip key={v} removeLabel={t(`${p}.removeColor`, { name: v })} onRemove={() => set('sizes', form.sizes.filter((x) => x !== v))}>{v}</Chip>
            ))}
            <ValueInput upper label={t(`${p}.sizes`)} onAdd={addSizes} />
          </div>
          <FieldError error={errors.sizes?.message} />
          <div className="flex flex-wrap items-center gap-1.5">
            <OptionPick
              label={t(`${p}.colors`)}
              value={form.colors.map((c) => c.name)}
              onChange={(v) => set('colors', v.map((name) => [...form.colors, ...COLORS].find((c) => c.name === name)!))}
              options={COLORS.map((c) => ({ value: c.name, icon: <Swatch hex={c.hex} /> }))}
            />
            {form.colors.map((c) => (
              <Chip key={c.name} removeLabel={t(`${p}.removeColor`, { name: c.name })} onRemove={() => set('colors', form.colors.filter((x) => x.name !== c.name))}>
                <Swatch hex={c.hex} /> {c.name}
              </Chip>
            ))}
            <form onSubmit={(e) => { e.preventDefault(); addColor() }} className="flex items-center gap-1">
              <input type="color" value={colorHex} onChange={(e) => setColorHex(e.target.value)} aria-label={t(`${p}.colorPick`)} className="size-9 cursor-pointer rounded-lg border bg-card p-1" />
              <Input className="h-9 w-24 border-dashed" value={colorName} onChange={(e) => setColorName(e.target.value)} placeholder={t(`${p}.addValue`)} aria-label={t(`${p}.colorName`)} />
              {colorName.trim() && <Button type="submit" variant="outline" className="h-9">{t(`${p}.add`)}</Button>}
            </form>
          </div>
          <FieldError error={errors.colors?.message} />
          {form.groups.map((g, i) => (
            <div key={i} className="flex flex-wrap items-center gap-1.5">
              <Input className="mr-1 h-9 w-28" value={g.name} maxLength={100} onChange={(e) => setGroup(i, { ...g, name: e.target.value })} placeholder={t(`${p}.optionName`)} aria-label={t(`${p}.optionName`)} />
              {g.values.map((v) => (
                <Chip key={v} removeLabel={t(`${p}.removeColor`, { name: v })} onRemove={() => setGroup(i, { ...g, values: g.values.filter((x) => x !== v) })}>{v}</Chip>
              ))}
              <ValueInput label={g.name || t(`${p}.optionName`)} onAdd={(vs) => setGroup(i, { ...g, values: [...g.values, ...vs.filter((v) => !g.values.includes(v))] })} />
              <button type="button" onClick={() => setGroup(i, null)} aria-label={t(`${p}.removeOption`)} className="rounded p-1 text-muted-foreground hover:text-destructive">
                <X className="size-4" />
              </button>
            </div>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {form.groups.length < MAX_GROUPS && (
              <button type="button" onClick={() => set('groups', [...form.groups, { name: '', values: [] }])} className="h-9 rounded-lg border border-dashed px-3 text-[13px] text-muted-foreground hover:bg-muted">
                {t(`${p}.addOption`)}
              </button>
            )}
            {form.sizes.length > 0 && form.colors.length > 0 && (
              <span className="text-xs text-muted-foreground">
                {t(`${p}.combosPre`)}
                <b className="text-primary">{t(`${p}.combosCount`, { count: form.groups.reduce((n, g) => n * Math.max(g.values.length, 1), form.sizes.length * form.colors.length) })}</b>
                {t(`${p}.combosPost`, { parts: [form.sizes.length, form.colors.length, ...form.groups.map((g) => g.values.length).filter(Boolean)].join(' × ') })}
              </span>
            )}
          </div>
          <FieldError error={errors.groups?.message ?? errors.groups?.root?.message} />
        </div>
      </Row>
      <Row label={t(`${p}.unit`)} required>
        <div className="flex flex-wrap items-center gap-2">
          <div role="radiogroup" className="inline-flex rounded-lg bg-muted p-1">
            {UNITS.map((u) => (
              <button
                key={u}
                type="button"
                role="radio"
                aria-checked={form.unit === u}
                onClick={() => set('unit', u)}
                className={cn('rounded-md px-3 py-1.5 text-[13px] font-semibold', form.unit === u ? 'bg-card text-primary shadow-sm' : 'text-muted-foreground')}
              >
                {t(`${p}.units.${u}`)}
              </button>
            ))}
          </div>
          {form.unit === 'box' ? (
            <UnitInput className="w-40" before="1박스 =" after={t(`${p}.units.ea`)} inputMode="numeric" value={form.boxQuantity} onChange={(e) => set('boxQuantity', e.target.value.replace(/\D/g, ''))} aria-invalid={!!errors.boxQuantity} aria-label={t(`${p}.boxQuantity`)} />
          ) : (
            <span className="text-xs text-muted-foreground">{t(`${p}.unitHint`)}</span>
          )}
        </div>
        {form.unit === 'box' && <FieldError error={errors.boxQuantity?.message} className="mt-1.5" />}
      </Row>
      <Row label={t(`${p}.price`)} sub={t(`${p}.priceSub`)} required>
        <div className="flex items-center gap-2">
          <UnitInput className="w-40" before="¥" inputMode="decimal" value={form.price} onChange={(e) => set('price', e.target.value.replace(/[^\d.]/g, ''))} aria-invalid={!!errors.price} aria-label={t(`${p}.price`)} />
          <span className="text-sm text-muted-foreground">{t(`${p}.pricePer`, { unit: t(`${p}.units.${form.unit as 'pcs'}`, { defaultValue: form.unit }) })}</span>
        </div>
        <FieldError error={errors.price?.message} className="mt-1.5" />
      </Row>
      <Row label={t(`${p}.moqLead`)} sub={t(`${p}.optional`)}>
        <div className="grid gap-2 sm:grid-cols-2">
          <Input className="h-10" inputMode="numeric" value={form.moq} onChange={(e) => set('moq', e.target.value.replace(/\D/g, ''))} placeholder={t(`${p}.moqPlaceholder`, { unit: t(`${p}.units.${form.unit as 'pcs'}`, { defaultValue: form.unit }) })} aria-label="MOQ" />
          <Input className="h-10" maxLength={100} {...register('lead')} placeholder={t(`${p}.leadPlaceholder`)} aria-label={t(`${p}.moqLead`)} />
        </div>
      </Row>
      <Row label={t(`${p}.status`)}>
        <div role="radiogroup" className="flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
          {STATUSES.map((v) => (
            <label key={v} className="flex items-center gap-1.5">
              <input type="radio" className="accent-primary" checked={form.status === v} onChange={() => set('status', v)} />
              {t(`${p}.statuses.${v}`)}
            </label>
          ))}
        </div>
      </Row>
      <Row label={t(`${p}.memo`)} sub={t(`${p}.memoSub`)}>
        <Input className="h-10" maxLength={2000} {...register('memo')} placeholder={t(`${p}.memoPlaceholder`)} />
      </Row>

      <div className="grid grid-cols-2 gap-2 border-t pt-4">
        <Button variant="outline" className="h-12" onClick={onReset}>{t('adminPages.cancel')}</Button>
        <Button className="h-12 font-bold" disabled={busy} onClick={submit}>{t(editing ? `${p}.saveEdit` : `${p}.register`)}</Button>
      </div>
    </section>
  )
}

/** 사입 품목 등록: 왼쪽 등록된 품목(고객 사입 화면에 그대로 공개), 오른쪽 등록 폼 */
export default function SourcingItems() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const onError = useSourcingError()
  const excelInput = useRef<HTMLInputElement>(null)
  const [importing, setImporting] = useState(false)
  // 폼은 열 때마다 새로 만든다 (등록·취소 뒤 빈 폼으로)
  const [initial, setInitial] = useState<Form>(EMPTY)
  const [formKey, setFormKey] = useState(0)
  const open = (f: Form) => {
    setInitial(f)
    setFormKey((k) => k + 1)
  }
  const [query, setQuery] = useState('')
  const [market, setMarket] = useState<string>('all')
  const q = useDebounced(query.trim())
  const [page, setPage] = usePage(q, market)
  const { data } = useSourcingItems({ q, market: market === 'all' ? undefined : market, page, pageSize: PAGE_SIZE }, true)
  const shown = data?.items ?? []
  const total = data?.total ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const edit = (i: SourcingItem) => open(toForm(i))

  // 엑셀(.xlsx, 첫 시트 최대 100개) 일괄 등록. 한 줄이라도 틀리면 BE가 전부 등록하지 않는다
  const importExcel = async (file: File) => {
    const body = new FormData()
    body.append('file', file)
    setImporting(true)
    const res = await postJson<{ items: unknown[] }>(EXCEL_URL, body)
    setImporting(false)
    // "3행: 등록된 고객번호를 확인해 주세요."처럼 줄 번호가 있으면 서버 문장도 보여 준다
    if (!res.ok && /^\d+행/.test(res.message ?? '')) return void toast.error(t('sourcing.errors.INVALID_IMPORT_ROW'), { description: res.message, duration: 10_000 })
    if (!res.ok) return onError(new Error(res.code))
    await queryClient.invalidateQueries({ queryKey: ITEMS_KEY })
    toast.success(t(`${p}.imported`, { count: res.data.items.length }))
  }

  return (
    <div>
      <PageHead
        title={t(`${p}.title`)}
        desc={t(`${p}.desc`)}
        actions={
          <>
            <Button variant="outline" onClick={() => download(EXCEL_URL)}><Download /> {t(`${p}.excelTemplate`)}</Button>
            <Button variant="outline" disabled={importing} onClick={() => excelInput.current?.click()} title={t(`${p}.excelHint`)}>{t(`${p}.excel`)}</Button>
            <input
              ref={excelInput}
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (file) importExcel(file)
                e.target.value = ''
              }}
            />
          </>
        }
      />
      {/* OEM 제작상품과 같은 배치: 왼쪽 등록된 품목, 오른쪽 등록·수정 */}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section className={cn(panel, 'p-5')}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-base font-bold">
              {t(`${p}.listTitle`)} <span className="text-sm font-normal text-muted-foreground">{t(`${p}.listCount`, { count: total })}</span>
            </h2>
            <Badge variant="success">{t(`${p}.public`)}</Badge>
          </div>
          <div className="mb-3 flex flex-wrap gap-2">
            <div className="relative min-w-40 flex-1">
              <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={query} maxLength={100} onChange={(e) => setQuery(e.target.value)} placeholder={t(`${p}.searchPlaceholder`)} aria-label={t('adminPages.search')} className="h-10 pl-9" />
            </div>
            {(['all', ...MARKETS] as const).map((m) => {
              const value = m === 'all' ? 'all' : MARKET_NAMES[m]
              return (
                <Chip key={m} active={market === value} onClick={() => setMarket(value)}>
                  {m === 'all' ? t('sourcing.all') : t(`sourcing.markets.${m}`)}
                </Chip>
              )
            })}
          </div>
          <ul className="divide-y divide-divider">
            {shown.length === 0 && <li className="py-10 text-center text-sm text-muted-foreground">{t(`${p}.empty`)}</li>}
            {shown.map((i) => {
              const current = initial.id === i.id
              return (
                <li key={i.id} className={cn('flex flex-wrap items-center gap-3 py-3 sm:flex-nowrap', current && '-mx-5 bg-primary-soft/40 px-5 shadow-[inset_3px_0_0_var(--primary)]')}>
                  <div className="relative flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-[10px] text-subtle-foreground">
                    {i.photos[0] ? <Thumb src={i.photos[0].url} /> : t(`${p}.cover`)}
                    <span className="absolute right-0.5 bottom-0.5 rounded bg-foreground/70 px-1 text-[9px] text-background">{t(`${p}.photoCount`, { count: i.photos.length })}</span>
                  </div>
                  <div className="min-w-0 basis-[calc(100%-3.75rem)] sm:flex-1">
                    <div className="truncate text-sm">
                      <b className="mr-1.5">{i.code}</b>
                      {i.name && <span className="mr-1.5">{i.name}</span>}
                      <span className="text-xs text-muted-foreground">{legacySource(i) === 'market' ? `${marketLabel(t, i.market)} · ${i.shop}` : t(`${p}.sources.${legacySource(i)}`)}</span>
                      {!i.active && <Badge variant="secondary" className="ml-1.5">{t(`${p}.inactive`)}</Badge>}
                      {i.active && i.soldOut && <Badge variant="warning" className="ml-1.5">{t(`${p}.soldOutBadge`)}</Badge>}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      {i.colors.map((c) => c.name).join(' · ')} / {i.sizes.join(' ')}
                    </div>
                  </div>
                  <b className="mr-auto tabular-nums sm:mr-0">{yuan(i.price)}</b>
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
                  <button key={n} type="button" aria-current={page === n ? 'page' : undefined} onClick={() => setPage(n)} className={cn('size-8 rounded-md', page === n ? 'bg-primary-soft font-bold text-accent-foreground' : 'text-muted-foreground hover:bg-muted')}>
                    {n}
                  </button>
                ),
              )}
              <button type="button" aria-label={t('common.next')} disabled={page >= pages} onClick={() => setPage(page + 1)} className="size-8 rounded-md text-muted-foreground hover:bg-muted disabled:opacity-40">›</button>
            </div>
          )}
        </section>

        <ItemForm key={formKey} initial={initial} onReset={() => open(EMPTY)} />
      </div>
    </div>
  )
}
