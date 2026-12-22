import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Controller, useFormContext } from 'react-hook-form'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useFactoryOptions } from '../factories/data'
import { Field } from '@/components/form/field'
import { chipClass, Section } from './form-parts'
import { PROCESS_TYPES, type NewOrderForm } from './schema'

/** 거래한 공장 중에서 고르기. current는 수정 중인 오더에 적힌 공장이라 목록에서 빠졌어도 남긴다 */
function FactoryPick({ current }: { current?: string }) {
  const { t } = useTranslation()
  const { control, getValues, setValue } = useFormContext<NewOrderForm>()
  const { data: options } = useFactoryOptions()
  const kept = options && current && current !== 'ben' && !options.some((f) => f.name === current)
  const factoryOptions = [
    { value: 'ben', name: 'ben', description: '', history: undefined },
    ...(kept ? [{ value: 'current', name: current, description: '', history: undefined }] : []),
    ...(options ?? []),
  ]

  // 임시저장·리오더로 들어온 공장이 선택지에 없으면 BEN에 맡기기로
  useEffect(() => {
    const v = getValues('factory')
    if (options && v !== 'ben' && v !== current && !options.some((f) => f.name === v)) setValue('factory', 'ben')
  }, [options, current, getValues, setValue])

  return (
    <Field label={t('newOrder.fields.factory')}>
      <Controller
        control={control}
        name="factory"
        render={({ field }) => (
          <RadioGroup value={field.value} onValueChange={field.onChange} aria-label={t('newOrder.fields.factory')}>
            {factoryOptions.map((f) => (
              <label
                key={f.value}
                className="flex cursor-pointer items-center gap-3 rounded-xl border bg-card px-4 py-3 transition-colors hover:bg-muted has-data-checked:border-primary has-data-checked:bg-accent"
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg border bg-card text-[10px] font-semibold text-muted-foreground">
                  {f.value === 'ben' ? t('newOrder.factoryBen.tag') : t('newOrder.factoryTag')}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-bold">{f.value === 'ben' ? t('newOrder.factoryBen.name') : f.name}</span>
                    {f.history !== undefined && <Badge variant="success">{t('newOrder.factoryHistory', { count: f.history })}</Badge>}
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    {f.value === 'ben' ? t('newOrder.factoryBen.description') : f.description}
                  </div>
                </div>
                <RadioGroupItem value={f.name} />
              </label>
            ))}
          </RadioGroup>
        )}
      />
    </Field>
  )
}

/** admin: 관리자는 고객의 공장 목록을 못 받아 이름을 직접 적는다 */
export function ScopeSection({ admin, current }: { admin?: boolean; current?: string }) {
  const { t } = useTranslation()
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<NewOrderForm>()

  return (
    <Section step={4} title={t('newOrder.sections.scope.title')} description={t('newOrder.sections.scope.description')}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('newOrder.fields.process')} required error={errors.process?.message}>
          <Controller
            control={control}
            name="process"
            render={({ field }) => (
              <ToggleGroup
                value={field.value ? [field.value] : []}
                onValueChange={(v) => v[0] && field.onChange(v[0])}
                aria-label={t('newOrder.fields.process')}
              >
                {PROCESS_TYPES.map((p) => (
                  <ToggleGroupItem key={p} value={p} className={chipClass}>
                    {t(`newOrder.processTypes.${p}`)}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            )}
          />
        </Field>

        <Field label={t('newOrder.fields.inspection')} htmlFor="inspection" error={errors.inspection?.message}>
          <Input id="inspection" placeholder={t('newOrder.fields.inspectionPlaceholder')} {...register('inspection')} aria-invalid={!!errors.inspection} />
        </Field>
      </div>

      {admin ? (
        <Field label={t('newOrder.fields.factory')} htmlFor="factory" error={errors.factory?.message}>
          <Input id="factory" {...register('factory')} aria-invalid={!!errors.factory} />
        </Field>
      ) : (
        <FactoryPick current={current} />
      )}
    </Section>
  )
}
