import { useTranslation } from 'react-i18next'
import { Controller, useFormContext } from 'react-hook-form'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { categoryOptions } from '@/lib/categories'
import { FormDate } from '@/components/form/date-input'
import { Field } from '@/components/form/field'
import { kstDate } from '@/lib/format'
import { Section } from './form-parts'
import type { NewOrderForm } from './schema'

export function BasicInfoSection() {
  const { t } = useTranslation()
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<NewOrderForm>()

  return (
    <Section step={1} title={t('newOrder.sections.basic.title')} description={t('newOrder.sections.basic.description')}>
      <Field label={t('newOrder.fields.productName')} htmlFor="productName" required error={errors.productName?.message}>
        <Input id="productName" placeholder={t('newOrder.fields.productNamePlaceholder')} {...register('productName')} aria-invalid={!!errors.productName} />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('newOrder.fields.category')} required error={errors.category?.message}>
          <Controller
            control={control}
            name="category"
            render={({ field }) => (
              <Select items={categoryOptions()} value={field.value || null} onValueChange={(v) => field.onChange(v ?? '')}>
                <SelectTrigger ref={field.ref} className="w-full bg-card px-3 data-[size=default]:h-10" aria-invalid={!!errors.category}>
                  <SelectValue placeholder={t('newOrder.fields.categoryPlaceholder')} />
                </SelectTrigger>
                <SelectContent>
                  {categoryOptions().map((c) => (
                    <SelectItem key={c.value} value={c.value}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </Field>

        <Field
          label={t('newOrder.fields.dueDate')}
          htmlFor="dueDate"
          hint={<span className="font-normal text-muted-foreground">{t('newOrder.fields.dueDateHint')}</span>}
          required
          error={errors.dueDate?.message}
        >
          <FormDate id="dueDate" control={control} name="dueDate" label={t('newOrder.fields.dueDate')} min={kstDate()} />
        </Field>
      </div>

      <Field label={t('newOrder.fields.internalCode')} htmlFor="internalCode" className="sm:w-1/2 sm:pr-2" error={errors.internalCode?.message}>
        <Input id="internalCode" placeholder={t('newOrder.fields.internalCodePlaceholder')} {...register('internalCode')} aria-invalid={!!errors.internalCode} />
      </Field>
    </Section>
  )
}
