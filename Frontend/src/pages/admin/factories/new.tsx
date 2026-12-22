import { zodResolver } from '@hookform/resolvers/zod'
import { Check } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { Field } from '@/components/form/field'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { useManagers } from '../customers/data'
import { factorySchema, type FactoryForm as FactoryFormValues } from '../schema'
import { FormPick, PageHead, Panel } from '../ui'
import { toInput, useAdminFactory, useFactoryActions, type FactoryInput } from './data'

const CATEGORIES = ['의류', '니트', '가방·잡화', '홈웨어', '원단·부자재']
const NONE = '__none__'
const EMPTY: FactoryFormValues = {
  code: '',
  name: '',
  legalName: '',
  countryCode: 'CN',
  region: '',
  address: '',
  primaryCategory: '',
  grade: 'GOOD',
  status: 'ACTIVE',
  tags: '',
  managerUserId: NONE,
  items: '',
  capacity: '',
  moq: '',
  lead: '',
  sample: '',
  payment: '계약금 30% 선입금, 잔금은 출고 전 지급',
  contactName: '',
  contactTitle: '',
  wechat: '',
  phone: '',
  email: '',
  memo: '',
}
const toForm = (i: FactoryInput): FactoryFormValues => ({ ...i, legalName: i.legalName ?? '', tags: i.tags.join(', '), managerUserId: i.managerUserId ?? NONE, memo: '' })
type TextKey = Exclude<keyof FactoryFormValues, 'grade' | 'status' | 'countryCode' | 'managerUserId'>

/** 공장 등록·수정 폼. initial이 있으면 수정 (PUT은 전체 저장이라 받은 값을 모두 다시 보낸다) */
export default function FactoryForm({ id, initial }: { id?: string; initial?: FactoryInput }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const p = 'adminPages.factories.form'
  const { save, addNote } = useFactoryActions(id)
  const { data: managers = [] } = useManagers()
  const { register, control, setValue, handleSubmit, formState: { errors, isSubmitting, isSubmitted } } = useForm<FactoryFormValues>({
    resolver: zodResolver(factorySchema),
    defaultValues: initial ? toForm(initial) : EMPTY,
  })
  const form = useWatch({ control }) as FactoryFormValues
  /** 라벨 + 글 입력칸 + 에러 */
  const text = (k: TextKey, { placeholder, max = 500, required, className, type }: { placeholder?: string; max?: number; required?: boolean; className?: string; type?: string } = {}) => (
    <Field label={t(`${p}.${k as 'name'}`)} htmlFor={`f-${k}`} required={required} error={errors[k]?.message} className={className}>
      <Input id={`f-${k}`} className="h-11" type={type} maxLength={max} {...register(k)} aria-invalid={!!errors[k]} placeholder={placeholder} />
    </Field>
  )

  // 옆 점검표도 같은 규칙(factorySchema)으로 본다
  const ok = (...keys: (keyof FactoryFormValues)[]) => keys.every((k) => factorySchema.shape[k].safeParse(form[k]).success)
  const checks = {
    basic: ok('code', 'name', 'region', 'primaryCategory'),
    terms: !!(form.capacity || form.moq || form.lead),
    contact: !!form.contactName.trim() && ok('email'),
  }

  const submit = handleSubmit(
    async ({ memo, ...f }) => {
      const savedId = await save({
        ...f,
        legalName: f.legalName || null,
        managerUserId: f.managerUserId === NONE ? null : f.managerUserId,
        tags: [...new Set(f.tags.split(',').map((s) => s.trim()).filter(Boolean))].slice(0, 30),
      })
      if (savedId && !id && memo) await addNote(savedId, memo)
      if (!savedId) return
      toast.success(t(id ? `${p}.updated` : `${p}.submitted`))
      navigate(`/admin/factories/${savedId}`)
    },
    () => toast.error(t('adminPages.validation.check')), // 폼이 길어 빨간 칸이 화면 밖일 수 있다
  )

  return (
    <div>
      <PageHead
        back={{ to: id ? `/admin/factories/${id}` : '/admin/factories', label: t('adminPages.factories.back') }}
        title={t(id ? `${p}.editTitle` : `${p}.title`)}
        desc={t(`${p}.desc`)}
      />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          <Panel title={t(`${p}.basic`)}>
            <p className="-mt-3 mb-4 text-xs text-muted-foreground">{t(`${p}.basicDesc`)}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {text('name', { placeholder: '화메이 니트', max: 160, required: true })}
              {text('legalName', { placeholder: '杭州华美针织有限公司' })}
              <div>
                {text('code', { placeholder: 'HZ-HUAMEI', max: 50, required: true })}
                <p className="mt-1.5 text-xs text-muted-foreground">{t(`${p}.codeHint`)}</p>
              </div>
              {text('region', { placeholder: '저장성 · 항저우', required: true })}
              {text('address', { className: 'sm:col-span-2' })}
              <Field label={t(`${p}.category`)} required className="sm:col-span-2" error={errors.primaryCategory?.message}>
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      aria-pressed={form.primaryCategory === c}
                      onClick={() => setValue('primaryCategory', c, { shouldValidate: isSubmitted })}
                      className={cn('rounded-lg border px-3 py-2 text-[13px]', form.primaryCategory === c ? 'border-primary bg-primary-soft font-semibold text-primary' : 'hover:bg-muted')}
                    >
                      {c}
                    </button>
                  ))}
                  <Input
                    className="h-9 w-32"
                    maxLength={500}
                    placeholder={t(`${p}.customCategory`)}
                    aria-label={t(`${p}.customCategory`)}
                    value={CATEGORIES.includes(form.primaryCategory) ? '' : form.primaryCategory}
                    onChange={(e) => setValue('primaryCategory', e.target.value, { shouldValidate: isSubmitted })}
                    aria-invalid={!!errors.primaryCategory}
                  />
                </div>
              </Field>
              <Field label={t(`${p}.grade`)}>
                <FormPick control={control} name="grade" label={t(`${p}.grade`)} options={(['EXCELLENT', 'GOOD'] as const).map((g) => ({ value: g, label: t(`adminPages.factories.grades.${g}`) }))} />
              </Field>
              {id && (
                <Field label={t(`${p}.status`)}>
                  <FormPick control={control} name="status" label={t(`${p}.status`)} options={(['ACTIVE', 'INACTIVE'] as const).map((s) => ({ value: s, label: t(`adminPages.factories.statusTabs.${s}`) }))} />
                </Field>
              )}
              {text('tags', { placeholder: '니트, 가디건, 니트 원피스', className: 'sm:col-span-2' })}
              {text('items', { placeholder: '니트, 가디건, 니트 원피스', className: 'sm:col-span-2' })}
            </div>
          </Panel>

          <Panel title={t(`${p}.terms`)}>
            <p className="-mt-3 mb-4 text-xs text-muted-foreground">{t(`${p}.termsDesc`)}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {text('capacity', { placeholder: '20,000 pcs' })}
              {text('moq', { placeholder: '200 pcs / 컬러' })}
              {text('lead', { placeholder: '35일', className: 'sm:col-span-2' })}
              {(['sample', 'payment'] as const).map((k) => (
                <Field key={k} label={t(`${p}.${k}`)} htmlFor={`f-${k}`} className="sm:col-span-2" error={errors[k]?.message}>
                  <Textarea id={`f-${k}`} rows={2} maxLength={500} {...register(k)} />
                </Field>
              ))}
            </div>
          </Panel>

          <Panel title={<>{t(`${p}.contact`)} <Badge variant="neutral">{t('adminPages.internal')}</Badge></>}>
            <p className="-mt-3 mb-4 text-xs text-muted-foreground">{t(`${p}.contactDesc`)}</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {text('contactName')}
              {text('contactTitle')}
              {text('wechat')}
              {text('phone', { placeholder: '+86 ' })}
              {text('email', { placeholder: 'sales@example.cn', max: 254, type: 'email', className: 'sm:col-span-2' })}
            </div>
          </Panel>
          {!id && <p className="text-xs text-muted-foreground">{t(`${p}.filesLater`)}</p>}
        </div>

        <div className="space-y-4 lg:sticky lg:top-20">
          <Panel title={t('adminPages.factories.benManager')}>
            <FormPick
              control={control}
              name="managerUserId"
              label={t('adminPages.factories.benManager')}
              options={[{ value: NONE, label: t('adminPages.customers.noManager') }, ...managers.map((m) => ({ value: m.userId, label: m.title ? `${m.name} · ${m.title}` : m.name }))]}
            />
            {!id && (
              <Field label={t(`${p}.memo`)} htmlFor="f-memo" className="mt-4" error={errors.memo?.message}>
                <Textarea id="f-memo" rows={3} maxLength={5000} {...register('memo')} placeholder={t(`${p}.memoPlaceholder`)} />
              </Field>
            )}
          </Panel>
          <Panel title={t(`${p}.check`)}>
            <ul className="space-y-2.5 text-sm">
              {(Object.keys(checks) as (keyof typeof checks)[]).map((k) => (
                <li key={k} className="flex items-center gap-2.5">
                  <span className={cn('flex size-5 items-center justify-center rounded-full', checks[k] ? 'bg-success-soft text-success' : 'bg-muted text-muted-foreground')}>
                    <Check className="size-3" />
                  </span>
                  {t(`${p}.checks.${k}`)}
                </li>
              ))}
            </ul>
            <Button className="mt-4 h-11 w-full font-bold" disabled={isSubmitting} onClick={submit}>{t(id ? `${p}.save` : `${p}.submit`)}</Button>
          </Panel>
        </div>
      </div>
    </div>
  )
}

/** 공장 정보 수정: 상세를 읽은 뒤 같은 폼으로 */
export function EditFactory() {
  const { t } = useTranslation()
  const { id } = useParams()
  const { data, isError } = useAdminFactory(id)
  if (isError) return <p className="py-16 text-center text-sm text-muted-foreground">{t('factories.notFound')}</p>
  if (!data) return <p className="py-16 text-center text-sm text-muted-foreground">{t('adminPages.deposit.loading')}</p>
  return <FactoryForm key={id} id={id} initial={toInput(data)} />
}
