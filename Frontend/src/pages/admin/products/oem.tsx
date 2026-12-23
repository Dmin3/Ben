import { zodResolver } from '@hookform/resolvers/zod'
import { Popover } from '@base-ui/react/popover'
import { CircleQuestionMark, ImageIcon, Plus } from 'lucide-react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { FieldError } from '@/components/form/field'
import { Pager } from '@/components/pager'
import { PhotoGrid } from '@/components/photo-grid'
import { Thumb } from '@/components/thumb'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { deleteJson, patchJson, postJson } from '@/lib/api'
import { categories, categoryLabel, categoryOptions } from '@/lib/categories'
import { day, num } from '@/lib/format'
import { useApiDone, useDebounced, usePage } from '@/lib/hooks'
import { OEM_KEY, photoUploadUrl, photoUrl, useOemProduct, useOemProducts, type OemProduct } from '@/lib/oem'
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
const PAGE_SIZE = 20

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
const EMPTY: OemForm = { accountId: '', name: '', category: categories[0], factoryId: null, unitPrice: '', moq: '', moqUnit: 'pcs', avgLeadDays: '', quality: null, qualityMemo: '', visible: true }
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

/** 오른쪽 등록·수정 폼 */
function Editor({ product, customers, onSaved }: { product?: OemProduct; customers: { value: string; label: string }[]; onSaved: (id: string) => void }) {
  const { t } = useTranslation()
  const factories = useFactoryChoices()
  const { save, setVisible, upload, removePhoto } = useOemActions()
  // 새 상품의 사진은 저장할 때 함께 올린다
  const [pending, setPending] = useState<{ file: File; url: string }[]>([])
  const [uploading, setUploading] = useState(false)
  const photos = product
    ? product.images.map((x) => ({ id: x.id, src: photoUrl(product.id, x.id, true), name: x.name }))
    : pending.map((x) => ({ id: x.url, src: x.url, name: x.file.name }))
  const addPhotos = async (files: File[]) => {
    if (!product) return setPending((l) => [...l, ...files.map((file) => ({ file, url: URL.createObjectURL(file) }))])
    setUploading(true)
    let ok = 0
    for (const f of files) if (await upload(product.id, f)) ok++
    setUploading(false)
    if (ok) toast.success(t(`${p}.photoAdded`, { count: ok }))
  }
  const { register, control, setValue, handleSubmit, formState: { errors, isSubmitting, isSubmitted } } = useForm<OemForm>({
    resolver: zodResolver(oemSchema),
    defaultValues: product ? toForm(product) : EMPTY,
  })
  const f = useWatch({ control }) as OemForm
  const row = 'grid gap-2 border-b border-divider py-4 sm:grid-cols-[90px_minmax(0,1fr)]'
  const label = 'text-[13px] font-semibold'
  const star = <span className="ml-0.5 text-destructive">*</span>
  const firstOrder = product?.history.at(-1)

  const submit = (hide?: boolean) =>
    handleSubmit(async (v) => {
      const visible = hide ? false : v.visible
      const saved = await save({ ...v, visible }, product?.id)
      if (!saved || saved === true) return
      if (!product) for (const x of pending) await upload(saved.id, x.file)
      toast.success(t(hide ? `${p}.hidden` : `${p}.saved`))
      onSaved(saved.id)
    }, async () => {
      // 숨기기는 빈 칸이 있어도 막지 않는다
      if (hide && product && (await setVisible(product.id, false))) toast.success(t(`${p}.hidden`))
    })

  return (
    <Panel
      title={t(product ? `${p}.edit` : `${p}.add`)}
      action={product && <Badge variant={ORIGIN_BADGE[product.origin]}>{t(`${p}.origins.${product.origin}`)}{firstOrder && ` · ${shortCode(firstOrder.orderCode)}`}</Badge>}
      className="self-start"
    >
      <div className={row}>
        <span className={label}>{t(`${p}.fields.customer`)}{star}</span>
        {/* 등록 후에는 화주를 바꿀 수 없다 (BE 정책) */}
        <div className="space-y-1.5">
          <FormPick control={control} name="accountId" label={t(`${p}.fields.customer`)} placeholder={t(`${p}.pickCustomer`)} options={customers} disabled={!!product} />
          <FieldError error={errors.accountId?.message} />
        </div>
      </div>
      <div className={row}>
        <span className={label}>{t(`${p}.fields.photos`)}</span>
        <PhotoGrid
          photos={photos}
          maxMB={10}
          busy={uploading || isSubmitting}
          onAdd={addPhotos}
          onRemove={(i) => (product ? removePhoto(product.id, product.images[i].id) : setPending((l) => l.filter((_, n) => n !== i)))}
        />
      </div>
      <div className={row}>
        <span className={label}>{t(`${p}.fields.name`)}{star}</span>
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
            options={[...categoryOptions(), ...(categories.some((c) => c === f.category) ? [] : [{ value: f.category, label: f.category }])]}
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
          {t(`${p}.fields.priceMoq`)}{star}
          <span className="block text-[11px] font-normal text-muted-foreground">{t(`${p}.recentBasis`)}</span>
        </span>
        <div className="space-y-1.5">
          <div className="grid grid-cols-[1fr_1fr_80px] gap-2">
            <UnitInput before="¥" inputMode="decimal" {...register('unitPrice', { onChange: (e) => setValue('unitPrice', e.target.value.replace(/[^\d.]/g, '')) })} aria-invalid={!!errors.unitPrice} aria-label={t(`${p}.cols.price`)} />
            <UnitInput inputMode="numeric" {...register('moq', { onChange: (e) => setValue('moq', e.target.value.replace(/\D/g, '')) })} placeholder="MOQ" aria-invalid={!!errors.moq} aria-label="MOQ" />
            <FormPick control={control} name="moqUnit" label={t(`${p}.moqUnit`)} options={(['pcs', 'ea'] as const).map((u) => ({ value: u, label: t(`adminPages.sourcing.units.${u}`) }))} />
          </div>
          <FieldError error={errors.unitPrice?.message} />
          <FieldError error={errors.moq?.message} />
        </div>
      </div>
      <div className={row}>
        <span className={label}>{t(`${p}.fields.lead`)}{star}</span>
        <div className="space-y-1.5">
          <UnitInput className="w-32" after={t(`${p}.daysUnit`)} inputMode="numeric" {...register('avgLeadDays', { onChange: (e) => setValue('avgLeadDays', e.target.value.replace(/\D/g, '')) })} aria-invalid={!!errors.avgLeadDays} aria-label={t(`${p}.fields.lead`)} />
          <FieldError error={errors.avgLeadDays?.message} />
        </div>
      </div>
      <div className={row}>
        <span className={label}>{t(`${p}.fields.quality`)}{star}</span>
        <div className="space-y-2">
          <div className="flex gap-2">
            {(['A', 'B', 'C'] as const).map((q) => (
              <button
                key={q}
                type="button"
                aria-pressed={f.quality === q}
                onClick={() => setValue('quality', f.quality === q ? null : q, { shouldValidate: isSubmitted })}
                className={cn('h-9 rounded-lg border px-3 text-[13px] font-semibold', f.quality === q ? 'border-primary bg-primary-soft text-accent-foreground' : 'hover:bg-muted')}
              >
                {t(`${p}.quality.${q}`)}
              </button>
            ))}
          </div>
          <FieldError error={errors.quality?.message} />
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

/** 고객사 묶음의 개수. 이 쪽에 보이는 줄이 아니라 그 고객사 전체 */
function GroupCount({ query }: { query: Parameters<typeof useOemProducts>[0] }) {
  const { t } = useTranslation()
  const { data } = useOemProducts(query, true)
  return data && <span className="text-xs font-normal text-muted-foreground">{t(`${p}.groupCount`, { count: data.total })}</span>
}

/** 상품관리 › 제작상품(OEM): 첫 양산 승인 때 자동 등록되고(비공개), 여기서 직접 추가·수정·공개한다 */
export default function OemProducts() {
  const { t } = useTranslation()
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
  const q = useDebounced(query.trim())
  const [page, setPage] = usePage(q, customer, factory, origin)
  const filter = {
    q,
    accountId: customer === ALL ? undefined : customer,
    factoryId: factory === ALL ? undefined : factory,
    origin: origin === ALL ? undefined : (origin as OemProduct['origin']),
  }
  const { data } = useOemProducts({ ...filter, sort: 'customer', page, pageSize: PAGE_SIZE }, true)
  const rows = data?.items ?? []
  const total = data?.total ?? 0
  // 쪽을 넘기거나 검색해도 고치던 상품은 그대로 둔다
  const { data: first } = useOemProducts({ sort: 'customer', page: 1, pageSize: 1 }, true)
  const { data: picked } = useOemProduct(selected === 'new' ? null : selected, true)
  const editing = selected === 'new' ? undefined : selected ? (rows.find((o) => o.id === selected) ?? picked) : first?.items[0]
  // 서버가 고객사 이름순으로 준다. 쪽은 건수로 나눠서 경계에 걸린 고객사는 다음 쪽에 이어진다
  const groups = [...new Set(rows.map((o) => o.accountId))].map((id) => ({ id, items: rows.filter((o) => o.accountId === id) }))
  const customers = customerRows.map((c) => ({ value: c.id, label: c.name }))
  const dash = <span className="text-subtle-foreground">-</span>

  const toggle = async (o: OemProduct, visible: boolean) => {
    // 저장할 때와 같은 규칙. 빈 칸이 있으면 공개하지 않고 그 상품을 연다
    if (visible && !oemSchema.safeParse(toForm(o)).success) {
      setSelected(o.id)
      return void toast.error(t(`${p}.fillFirst`))
    }
    if (await setVisible(o.id, visible)) toast.success(t(visible ? `${p}.shown` : `${p}.hidden`))
  }

  return (
    <div>
      <PageHead
        title={t(`${p}.title`)}
        desc={t(`${p}.desc`)}
        actions={<Button className="font-bold" onClick={() => setSelected('new')}><Plus /> {t(`${p}.add`)}</Button>}
      />
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.9fr)_minmax(360px,1fr)]">
        <Panel title={<>{t(`${p}.listTitle`)} <span className="text-[13px] font-normal text-muted-foreground">{t(`${p}.count`, { count: total })}</span></>}>
          <div className="mb-3 grid gap-2 sm:grid-cols-[minmax(0,1fr)_repeat(3,130px)]">
            <Input className="h-10" value={query} maxLength={100} onChange={(e) => setQuery(e.target.value)} placeholder={t(`${p}.searchPlaceholder`)} aria-label={t(`${p}.searchPlaceholder`)} />
            <Pick label={t(`${p}.allCustomers`)} value={customer} onChange={setCustomer} options={[{ value: ALL, label: t(`${p}.allCustomers`) }, ...customers]} />
            <Pick label={t(`${p}.allFactories`)} value={factory} onChange={setFactory} options={[{ value: ALL, label: t(`${p}.allFactories`) }, ...factories.map((f) => ({ value: f.id, label: f.name }))]} />
            <Pick label={t(`${p}.allOrigins`)} value={origin} onChange={setOrigin} options={[{ value: ALL, label: t(`${p}.allOrigins`) }, ...(['first', 'manual'] as const).map((o) => ({ value: o, label: t(`${p}.origins.${o}`) }))]} />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px]">
              <thead>
                <tr className="bg-muted/40">
                  {(['product', 'origin', 'price', 'moq', 'lead', 'quality', 'runs', 'recent', 'visible'] as const).map((c) => (
                    <th key={c} className={cn(th, ['price', 'moq', 'lead', 'runs'].includes(c) && 'text-right', c === 'visible' && 'sticky right-0 bg-[color-mix(in_srgb,var(--muted)_40%,var(--card))]')}>{t(`${p}.cols.${c}`)}</th>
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
              {groups.map(({ id, items }) => {
                return (
                  <tbody key={id}>
                    <tr className="border-b bg-muted/30">
                      <td colSpan={9} className="px-3 py-2 text-[13px] font-bold">
                        {nameOf.get(id) ?? '-'} <GroupCount query={{ ...filter, accountId: id, pageSize: 1 }} />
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
                              {o.images[0] ? <Thumb src={photoUrl(o.id, o.images[0].id, true)} /> : <ImageIcon className="size-4" />}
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
                        {/* 표가 좁아 옆으로 밀려도 공개 스위치는 늘 보인다 */}
                        <td className={cn(td, 'sticky right-0 bg-card', editing?.id === o.id && 'bg-[color-mix(in_srgb,var(--primary-soft)_40%,var(--card))]')} onClick={(e) => e.stopPropagation()}>
                          <Switch checked={o.visible} onChange={(v) => toggle(o, v)} label={t(`${p}.cols.visible`)} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                )
              })}
            </table>
          </div>
          <Pager page={page} total={total} pageSize={PAGE_SIZE} onChange={setPage} className="mt-3" />
        </Panel>
        {(editing || selected === 'new') && (
          // 사진 추가로는 입력 중인 폼을 지우지 않는다. 목록에서 공개를 바꾸면 폼을 새로 그려 옛 공개값으로 덮어쓰지 않게 한다
          <Editor key={editing ? `${editing.id}-${editing.visible}` : 'new'} product={editing} customers={customers} onSaved={setSelected} />
        )}
      </div>
    </div>
  )
}
