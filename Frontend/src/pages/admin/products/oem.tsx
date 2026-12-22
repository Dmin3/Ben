import { zodResolver } from '@hookform/resolvers/zod'
import { Popover } from '@base-ui/react/popover'
import { CircleQuestionMark, ImageIcon, Plus, X } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { FieldError } from '@/components/form/field'
import { Badge } from '@/components/ui/badge'
import { ask } from '@/components/ui/ask'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { deleteJson, patchJson, postJson } from '@/lib/api'
import { categories, categoryLabel } from '@/lib/categories'
import { day, num } from '@/lib/format'
import { useApiDone } from '@/lib/hooks'
import { OEM_KEY, photoUploadUrl, photoUrl, useOemProducts, type OemProduct } from '@/lib/oem'
import { shortCode } from '@/lib/orders'
import { cn } from '@/lib/utils'
import { useCustomerList } from '../customers/data'
import { useFactoryChoices } from '../factories/data'
import { oemSchema, type OemForm } from '../schema'
import { td, th } from '../styles'
import { FormPick, PageHead, Panel, Pick, Switch, UnitInput } from '../ui'

const p = 'adminPages.oem'
const ORIGIN_BADGE = { first: 'purple', manual: 'warning' } as const
const QUALITY_BADGE = { A: 'info', B: 'success', C: 'neutral' } as const
const ALL = 'all'
const MAX_PHOTOS = 10

/** 폼 값(OemForm)의 숫자 칸은 입력 그대로 문자열로 들고 있다가 저장할 때 바꾼다 */
const toForm = (o: OemProduct): OemForm => ({
  accountId: o.accountId,
  name: o.name,
  category: o.category,
  factoryId: o.factoryId ?? null,
  unitPrice: o.unitPrice ?? '',
  moq: o.moq?.toString() ?? '',
  moqUnit: o.moqUnit,
  avgLeadDays: o.avgLeadDays?.toString() ?? '',
  quality: o.quality ?? null,
  qualityMemo: o.qualityMemo ?? '',
  visible: o.visible,
})
const EMPTY: OemForm = { accountId: '', name: '', category: categories[0].value, factoryId: null, unitPrice: '', moq: '', moqUnit: 'pcs', avgLeadDays: '', quality: null, qualityMemo: '', visible: true }
const int = (v: string) => (v.trim() ? Number(v.replace(/\D/g, '')) || null : null)

/** 제작상품 쓰기. 실패면 문구를 띄우고 null */
function useOemActions() {
  const done = useApiDone(`${p}.errors`, OEM_KEY)
  const base = '/api/admin/oem/products'
  return {
    save: async (f: OemForm, id?: string) => {
      const body = {
        name: f.name,
        category: f.category,
        factoryId: f.factoryId,
        unitPrice: f.unitPrice || null,
        moq: int(f.moq),
        moqUnit: f.moqUnit,
        avgLeadDays: int(f.avgLeadDays),
        quality: f.quality,
        qualityMemo: f.qualityMemo || null,
        visible: f.visible,
      }
      return done(id ? await patchJson<OemProduct>(`${base}/${id}`, body) : await postJson<OemProduct>(base, { ...body, accountId: f.accountId }))
    },
    setVisible: async (id: string, visible: boolean) => done(await patchJson(`${base}/${id}`, { visible })),
    upload: async (id: string, file: File) => {
      const body = new FormData()
      body.append('file', file)
      return done(await postJson(photoUploadUrl(id), body))
    },
    removePhoto: async (id: string, fileId: string) => done(await deleteJson(photoUrl(id, fileId, true))),
  }
}

/** 사진: 저장된 상품에만 올린다 (최대 10장, 먼저 올린 사진이 대표) */
function Photos({ product }: { product?: OemProduct }) {
  const { t } = useTranslation()
  const { upload, removePhoto } = useOemActions()
  const [busy, setBusy] = useState(false)
  if (!product) return <p className="text-xs text-muted-foreground">{t(`${p}.photoAfterSave`)}</p>

  const add = async (files: File[]) => {
    const list = files.slice(0, MAX_PHOTOS - product.images.length)
    if (!list.length) return
    setBusy(true)
    let ok = 0
    for (const f of list) if (await upload(product.id, f)) ok++
    setBusy(false)
    if (ok) toast.success(t(`${p}.photoAdded`, { count: ok }))
  }
  return (
    <div className="flex flex-wrap gap-2">
      {product.images.map((img, i) => (
        <div key={img.id} className="group relative size-16 overflow-hidden rounded-lg ring-1 ring-border">
          <img src={photoUrl(product.id, img.id, true)} alt={img.name} className="size-full object-cover" />
          {i === 0 && <span className="absolute inset-x-0 bottom-0 bg-black/50 text-center text-[10px] text-white">{t(`${p}.mainPhoto`)}</span>}
          <button
            type="button"
            aria-label={t(`${p}.removePhoto`)}
            onClick={async () => {
              if ((await ask({ title: t(`${p}.removePhotoConfirm`), ok: t('common.delete'), danger: true })) !== null) removePhoto(product.id, img.id)
            }}
            className="absolute top-0.5 right-0.5 rounded-full bg-black/60 p-0.5 text-white opacity-0 group-hover:opacity-100 focus:opacity-100"
          >
            <X className="size-3" />
          </button>
        </div>
      ))}
      {product.images.length < MAX_PHOTOS && (
        <label className={cn('flex size-16 cursor-pointer items-center justify-center rounded-lg border border-dashed text-subtle-foreground hover:bg-muted', busy && 'pointer-events-none opacity-50')}>
          <Plus className="size-4" />
          <span className="sr-only">{t(`${p}.addPhoto`)}</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            className="sr-only"
            onChange={(e) => {
              add([...(e.target.files ?? [])])
              e.target.value = ''
            }}
          />
        </label>
      )}
    </div>
  )
}

/** 오른쪽 등록·수정 폼 */
function Editor({ product, customers, onSaved }: { product?: OemProduct; customers: { value: string; label: string }[]; onSaved: (id: string) => void }) {
  const { t } = useTranslation()
  const factories = useFactoryChoices()
  const { save } = useOemActions()
  const { register, control, setValue, handleSubmit, formState: { errors, isSubmitting } } = useForm<OemForm>({
    resolver: zodResolver(oemSchema),
    defaultValues: product ? toForm(product) : EMPTY,
  })
  const f = useWatch({ control }) as OemForm
  const row = 'grid gap-2 border-b border-divider py-4 sm:grid-cols-[90px_minmax(0,1fr)]'
  const label = 'text-[13px] font-semibold'
  const firstOrder = product?.history.at(-1)

  const submit = (hide?: boolean) =>
    handleSubmit(async (v) => {
      const visible = hide ? false : v.visible
      const saved = await save({ ...v, visible }, product?.id)
      if (!saved || saved === true) return
      toast.success(t(hide ? `${p}.hidden` : `${p}.saved`))
      onSaved(saved.id)
    })

  return (
    <Panel
      title={t(product ? `${p}.edit` : `${p}.add`)}
      action={product && <Badge variant={ORIGIN_BADGE[product.origin]}>{t(`${p}.origins.${product.origin}`)}{firstOrder && ` · ${shortCode(firstOrder.orderCode)}`}</Badge>}
      className="self-start"
    >
      <div className={row}>
        <span className={label}>{t(`${p}.fields.customer`)}</span>
        {/* 등록 후에는 화주를 바꿀 수 없다 (BE 정책) */}
        <div className="space-y-1.5">
          <FormPick control={control} name="accountId" label={t(`${p}.fields.customer`)} placeholder={t(`${p}.pickCustomer`)} options={customers} disabled={!!product} />
          <FieldError error={errors.accountId?.message} />
        </div>
      </div>
      <div className={row}>
        <span className={label}>{t(`${p}.fields.photos`)}</span>
        <Photos product={product} />
      </div>
      <div className={row}>
        <span className={label}>{t(`${p}.fields.name`)}</span>
        <div className="space-y-1.5">
          <Input className="h-10" maxLength={160} {...register('name')} aria-invalid={!!errors.name} aria-label={t(`${p}.fields.name`)} />
          <FieldError error={errors.name?.message} />
        </div>
      </div>
      <div className={row}>
        <span className={label}>{t(`${p}.fields.categoryFactory`)}</span>
        <div className="grid grid-cols-2 gap-2">
          <FormPick
            control={control}
            name="category"
            label={t(`${p}.fields.category`)}
            // 목록에 없는 예전 값도 고른 상태로 보이게 넣어 둔다
            options={[...categories, ...(categories.some((c) => c.value === f.category) ? [] : [{ value: f.category, label: f.category }])]}
          />
          <Pick
            label={t(`${p}.fields.factory`)}
            value={f.factoryId ?? ALL}
            onChange={(v) => setValue('factoryId', v === ALL ? null : v)}
            options={[{ value: ALL, label: t(`${p}.noFactory`) }, ...factories.map((x) => ({ value: x.id, label: x.name }))]}
          />
        </div>
      </div>
      <div className={row}>
        <span className={label}>
          {t(`${p}.fields.priceMoq`)}
          <span className="block text-[11px] font-normal text-muted-foreground">{t(`${p}.recentBasis`)}</span>
        </span>
        <div className="space-y-1.5">
          <div className="grid grid-cols-[1fr_1fr_80px] gap-2">
            <UnitInput before="¥" inputMode="decimal" {...register('unitPrice', { onChange: (e) => setValue('unitPrice', e.target.value.replace(/[^\d.]/g, '')) })} aria-invalid={!!errors.unitPrice} aria-label={t(`${p}.cols.price`)} />
            <UnitInput inputMode="numeric" {...register('moq', { onChange: (e) => setValue('moq', e.target.value.replace(/\D/g, '')) })} placeholder="MOQ" aria-label="MOQ" />
            <FormPick control={control} name="moqUnit" label={t(`${p}.moqUnit`)} options={(['pcs', 'ea'] as const).map((u) => ({ value: u, label: t(`adminPages.sourcing.units.${u}`) }))} />
          </div>
          <FieldError error={errors.unitPrice?.message} />
        </div>
      </div>
      <div className={row}>
        <span className={label}>{t(`${p}.fields.lead`)}</span>
        <UnitInput className="w-32" after={t(`${p}.daysUnit`)} inputMode="numeric" {...register('avgLeadDays', { onChange: (e) => setValue('avgLeadDays', e.target.value.replace(/\D/g, '')) })} aria-label={t(`${p}.fields.lead`)} />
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
                onClick={() => setValue('quality', f.quality === q ? null : q)}
                className={cn('h-9 rounded-lg border px-3 text-[13px] font-semibold', f.quality === q ? 'border-primary bg-primary-soft text-primary' : 'hover:bg-muted')}
              >
                {t(`${p}.quality.${q}`)}
              </button>
            ))}
          </div>
          <Input className="h-10" maxLength={2000} {...register('qualityMemo')} placeholder={t(`${p}.qualityMemo`)} />
        </div>
      </div>
      <div className={row}>
        <span className={cn(label, 'flex items-center gap-1')}>
          {t(`${p}.fields.visible`)}
          <Popover.Root>
            <Popover.Trigger openOnHover aria-label={t(`${p}.visibleHelpOpen`)} className="rounded-full p-0.5 text-muted-foreground hover:text-foreground">
              <CircleQuestionMark className="size-4" />
            </Popover.Trigger>
            <Popover.Portal>
              <Popover.Positioner sideOffset={6} align="start" className="isolate z-50">
                <Popover.Popup className="w-[min(20rem,calc(100vw-2rem))] rounded-xl bg-popover p-4 text-[13px] leading-relaxed break-keep whitespace-pre-line text-popover-foreground shadow-lg ring-1 ring-foreground/10">
                  {t(`${p}.visibleHelp`)}
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
        </span>
        <Switch checked={f.visible} onChange={(v) => setValue('visible', v)} label={t(`${p}.fields.visible`)} />
      </div>
      {product && product.history.length > 0 && (
        <div className={row}>
          <span className={label}>
            {t(`${p}.fields.history`)}
            <span className="block text-[11px] font-normal text-muted-foreground">{t(`${p}.runs`, { count: product.runs })}</span>
          </span>
          <ul className="divide-y divide-divider">
            {product.history.map((h) => (
              <li key={h.id} className="flex items-center justify-between py-2 text-[13px]">
                <span>
                  <Link to={`/admin/orders/${h.id}`} title={h.orderCode} className="font-bold text-primary hover:underline">{shortCode(h.orderCode)}</Link>
                  <span className="block text-xs text-muted-foreground">
                    {t(`adminPages.steps.${h.stage}`)} · {t(`${p}.historyStatus.${h.status}`)}
                  </span>
                </span>
                <span className="tabular-nums">{day(h.createdAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button variant="outline" className="h-11" disabled={isSubmitting || !product?.visible} onClick={submit(true)}>{t(`${p}.hide`)}</Button>
        <Button className="h-11 font-bold" disabled={isSubmitting} onClick={submit()}>{t(`${p}.save`)}</Button>
      </div>
    </Panel>
  )
}

/** 상품관리 › 제작상품(OEM): 첫 양산 승인 때 자동 등록되고(비공개), 여기서 직접 추가·수정·공개한다 */
export default function OemProducts() {
  const { t } = useTranslation()
  const { data: list = [] } = useOemProducts(true)
  const customerRows = useCustomerList()
  const factories = useFactoryChoices()
  const { setVisible } = useOemActions()
  // null: 맨 위 상품, 'new': 새로 추가
  const [selected, setSelected] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [customer, setCustomer] = useState(ALL)
  const [factory, setFactory] = useState(ALL)
  const [origin, setOrigin] = useState(ALL)

  const nameOf = new Map(customerRows.map((c) => [c.id, c.name]))
  const factoryName = (id?: string | null) => factories.find((f) => f.id === id)?.name
  const editing = selected === 'new' ? undefined : (list.find((o) => o.id === selected) ?? list[0])
  const q = query.trim().toLowerCase()
  const rows = list.filter(
    (o) =>
      (customer === ALL || o.accountId === customer) &&
      (factory === ALL || o.factoryId === factory) &&
      (origin === ALL || o.origin === origin) &&
      (!q || [o.name, factoryName(o.factoryId), ...o.history.map((h) => h.orderCode)].some((v) => v?.toLowerCase().includes(q))),
  )
  const accountIds = [...new Set(rows.map((o) => o.accountId))]
  const customers = customerRows.map((c) => ({ value: c.id, label: c.name }))
  const dash = <span className="text-subtle-foreground">-</span>

  const toggle = async (o: OemProduct, visible: boolean) => {
    if (await setVisible(o.id, visible)) toast.success(t(visible ? `${p}.shown` : `${p}.hidden`))
  }

  return (
    <div>
      <PageHead
        title={t(`${p}.title`)}
        desc={t(`${p}.desc`)}
        actions={<Button className="font-bold" onClick={() => setSelected('new')}><Plus /> {t(`${p}.add`)}</Button>}
      />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(360px,1fr)]">
        <Panel title={<>{t(`${p}.listTitle`)} <span className="text-[13px] font-normal text-muted-foreground">{t(`${p}.count`, { count: list.length })}</span></>}>
          <div className="mb-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_repeat(3,130px)]">
            <Input className="h-10" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t(`${p}.searchPlaceholder`)} aria-label={t(`${p}.searchPlaceholder`)} />
            <Pick label={t(`${p}.allCustomers`)} value={customer} onChange={setCustomer} options={[{ value: ALL, label: t(`${p}.allCustomers`) }, ...customers]} />
            <Pick label={t(`${p}.allFactories`)} value={factory} onChange={setFactory} options={[{ value: ALL, label: t(`${p}.allFactories`) }, ...factories.map((f) => ({ value: f.id, label: f.name }))]} />
            <Pick label={t(`${p}.allOrigins`)} value={origin} onChange={setOrigin} options={[{ value: ALL, label: t(`${p}.allOrigins`) }, ...(['first', 'manual'] as const).map((o) => ({ value: o, label: t(`${p}.origins.${o}`) }))]} />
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
              {rows.length === 0 && (
                <tbody>
                  <tr>
                    <td colSpan={9} className="py-14 text-center text-sm text-muted-foreground">{t(`${p}.empty`)}</td>
                  </tr>
                </tbody>
              )}
              {accountIds.map((id) => {
                const items = rows.filter((o) => o.accountId === id)
                return (
                  <tbody key={id}>
                    <tr className="border-b bg-muted/30">
                      <td colSpan={9} className="px-3 py-2 text-[13px] font-bold">
                        {nameOf.get(id) ?? '-'} <span className="text-xs font-normal text-muted-foreground">{t(`${p}.groupCount`, { count: items.length })}</span>
                      </td>
                    </tr>
                    {items.map((o) => (
                      <tr
                        key={o.id}
                        onClick={() => setSelected(o.id)}
                        className={cn('cursor-pointer border-b border-divider hover:bg-muted/40', editing?.id === o.id && 'bg-primary-soft/40 shadow-[inset_3px_0_0_var(--primary)]')}
                      >
                        <td className={td}>
                          <div className="flex items-center gap-2.5">
                            <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-subtle-foreground">
                              {o.images[0] ? <img src={photoUrl(o.id, o.images[0].id, true)} alt="" className="size-full object-cover" /> : <ImageIcon className="size-4" />}
                            </span>
                            <span>
                              <b className="block text-[13px]">{o.name}</b>
                              <span className="text-xs text-muted-foreground">
                                {categoryLabel(o.category)} · {factoryName(o.factoryId) ?? t(`${p}.noFactory`)}
                              </span>
                            </span>
                          </div>
                        </td>
                        <td className={td}><Badge variant={ORIGIN_BADGE[o.origin]}>{t(`${p}.origins.${o.origin}`)}</Badge></td>
                        <td className={cn(td, 'text-right tabular-nums')}>{o.unitPrice === null ? dash : `¥${num(Number(o.unitPrice))}`}</td>
                        <td className={cn(td, 'text-right tabular-nums')}>{o.moq === null ? dash : t(o.moqUnit === 'pcs' ? 'units.pcs' : 'units.ea', { qty: num(o.moq) })}</td>
                        <td className={cn(td, 'text-right tabular-nums')}>{o.avgLeadDays === null ? dash : t('units.days', { count: o.avgLeadDays })}</td>
                        <td className={td}>{o.quality ? <Badge variant={QUALITY_BADGE[o.quality]}>{t(`${p}.quality.${o.quality}`)}</Badge> : dash}</td>
                        <td className={cn(td, 'text-right tabular-nums')}>{t('units.times', { count: o.runs })}</td>
                        <td className={cn(td, 'tabular-nums', !o.lastMadeAt && 'text-subtle-foreground')}>
                          {o.lastMadeAt ? day(o.lastMadeAt) : o.history.some((h) => h.status === 'active') ? t(`${p}.inProduction`) : '-'}
                        </td>
                        <td className={td} onClick={(e) => e.stopPropagation()}>
                          <Switch checked={o.visible} onChange={(v) => toggle(o, v)} label={t(`${p}.cols.visible`)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                )
              })}
            </table>
          </div>
        </Panel>
        {(editing || selected === 'new') && (
          // 사진 추가로는 입력 중인 폼을 지우지 않는다. 목록에서 공개를 바꾸면 폼을 새로 그려 옛 공개값으로 덮어쓰지 않게 한다
          <Editor key={editing ? `${editing.id}-${editing.visible}` : 'new'} product={editing} customers={customers} onSaved={setSelected} />
        )}
      </div>
    </div>
  )
}
