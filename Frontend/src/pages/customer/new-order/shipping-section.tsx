import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { Controller, useFormContext } from 'react-hook-form'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useMyInfo } from '../my-info/data'
import { Field } from '@/components/form/field'
import { chipClass, Section } from './form-parts'
import { SHIPPING_METHODS, type NewOrderForm } from './schema'

/** 도착지: 내 정보의 배송지 목록. current는 수정 중인 오더에 적힌 곳이라 목록에 없어도 남긴다 */
function DestinationPick({ current }: { current?: string }) {
  const { t } = useTranslation()
  const {
    control,
    getValues,
    setValue,
    formState: { errors },
  } = useFormContext<NewOrderForm>()
  const { data: info } = useMyInfo()
  const saved = info?.addresses.map((a) => `${a.name} · ${a.address}`)
  const destinations = [...new Set([...(current ? [current] : []), ...(saved ?? [])])]

  // 임시저장에 남은 배송지가 지워졌으면 비운다
  useEffect(() => {
    const v = getValues('destination')
    if (info && v && v !== current && !info.addresses.some((a) => `${a.name} · ${a.address}` === v)) setValue('destination', '')
  }, [info, current, getValues, setValue])

  return (
    <Controller
      control={control}
      name="destination"
      render={({ field }) => (
        <Select value={field.value || null} onValueChange={(v) => field.onChange(v ?? '')}>
          <SelectTrigger ref={field.ref} className="w-full bg-card px-3 data-[size=default]:h-10" aria-invalid={!!errors.destination}>
            <SelectValue placeholder={t('newOrder.fields.destinationPlaceholder')} />
          </SelectTrigger>
          <SelectContent>
            {destinations.map((d) => (
              <SelectItem key={d} value={d}>
                {d}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    />
  )
}

/** admin: 관리자는 고객의 배송지 목록 대신 직접 적는다 */
export function ShippingSection({ admin, current }: { admin?: boolean; current?: string }) {
  const { t } = useTranslation()
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<NewOrderForm>()

  return (
    <Section step={5} title={t('newOrder.sections.shipping.title')} description={t('newOrder.sections.shipping.description')}>
      <div className="grid gap-4 xl:grid-cols-2">
        <Field label={t('newOrder.fields.shipping')} required error={errors.shipping?.message}>
          <Controller
            control={control}
            name="shipping"
            render={({ field }) => (
              <ToggleGroup
                value={field.value ? [field.value] : []}
                onValueChange={(v) => v[0] && field.onChange(v[0])}
                aria-label={t('newOrder.fields.shipping')}
                className="flex-wrap"
              >
                {SHIPPING_METHODS.map((m) => (
                  <ToggleGroupItem key={m} value={m} className={chipClass}>
                    {t(`newOrder.shippingMethods.${m}`)}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            )}
          />
        </Field>

        <Field label={t('newOrder.fields.destination')} htmlFor={admin ? 'destination' : undefined} required error={admin && errors.destination ? 'validation.required' : errors.destination?.message}>
          {admin ? <Input id="destination" maxLength={500} {...register('destination')} aria-invalid={!!errors.destination} /> : <DestinationPick current={current} />}
        </Field>
      </div>
    </Section>
  )
}
