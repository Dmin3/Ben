import { useTranslation } from 'react-i18next'
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { AddressInput } from '@/components/form/address-input'
import { Field } from '@/components/form/field'
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { patchJson } from '@/lib/api'
import type { CertificateFields } from '@/lib/business-certificate'
import { formatBusinessNo, formatOnInput } from '@/lib/format'
import { CertificateRow } from './certificate-row'
import { useSaveMyInfo, type MyInfo } from './data'
import { DialogForm, EditButton, InfoRow } from './info-parts'
import { companySchema, type CompanyForm } from './schema'

type Company = MyInfo['company']

export function CompanyCard({ company, canEdit }: { company: Company; canEdit: boolean }) {
  const { t } = useTranslation()
  const save = useSaveMyInfo()
  const [open, setOpen] = useState(false)
  // 사업자등록증에서 읽은 값. 바로 저장하지 않고 수정 창에 채워 확인받는다
  const [read, setRead] = useState<CertificateFields>()

  const onSave = async (v: CompanyForm) => {
    const ok = await save(
      patchJson('/api/my-info/company', {
        name: v.name,
        nameEn: v.nameEn || null,
        ceoName: v.ceo || null,
        businessType: v.businessType || null,
        address: v.address || null,
        businessNo: v.businessNo || undefined,
      }),
    )
    if (!ok) return
    setOpen(false)
    toast.success(t('myInfo.company.saved'))
  }

  return (
    <Card id="my-info-company">
      <CardHeader>
        <CardTitle>{t('myInfo.company.title')}</CardTitle>
        {canEdit && (
          <CardAction>
            <EditButton
              onClick={() => {
                setRead(undefined)
                setOpen(true)
              }}
            />
          </CardAction>
        )}
      </CardHeader>
      <CardContent>
        <dl>
          <InfoRow label={t('myInfo.company.name')}>
            <span className="font-bold">{company.name}</span>
          </InfoRow>
          <InfoRow label={t('myInfo.company.nameEn')}>{company.nameEn ?? '-'}</InfoRow>
          <InfoRow label={t('myInfo.company.businessNo')}>
            <span className="tabular-nums">{company.businessNo ?? '-'}</span>
          </InfoRow>
          <InfoRow label={t('myInfo.company.ceo')}>{company.ceoName ?? '-'}</InfoRow>
          <InfoRow label={t('myInfo.company.businessType')}>{company.businessType ?? '-'}</InfoRow>
          <InfoRow label={t('myInfo.company.address')}>{company.address ?? '-'}</InfoRow>
          <CertificateRow
            certificate={company.certificate}
            canEdit={canEdit}
            onRead={(fields) => {
              setRead(fields)
              setOpen(true)
            }}
          />
        </dl>
      </CardContent>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <CompanyEditForm value={company} read={read} onSave={onSave} />
        </DialogContent>
      </Dialog>
    </Card>
  )
}

function CompanyEditForm({ value, read, onSave }: { value: Company; read?: CertificateFields; onSave: (v: CompanyForm) => Promise<void> }) {
  const { t } = useTranslation()
  // 예전에 가입한 회사는 전체 번호가 없어 가려져서 온다 (***-**-*1234). 한 번 다시 입력받는다
  const missingNo = !value.businessNo || value.businessNo.includes('*')
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<CompanyForm>({
    resolver: zodResolver(companySchema),
    defaultValues: {
      name: value.name,
      nameEn: value.nameEn ?? '',
      ceo: value.ceoName ?? '',
      businessType: value.businessType ?? '',
      address: value.address ?? '',
      businessNo: '',
      ...read,
    },
  })

  return (
    <DialogForm title={t('myInfo.company.editTitle')} description={read && t('myInfo.company.certificateRead')} onSubmit={handleSubmit(onSave)}>
      <Field label={t('myInfo.company.name')} htmlFor="c-name" required error={errors.name?.message}>
        <Input id="c-name" {...register('name')} aria-invalid={!!errors.name} />
      </Field>
      <Field label={t('myInfo.company.nameEn')} htmlFor="c-nameEn" error={errors.nameEn?.message}>
        <Input id="c-nameEn" {...register('nameEn')} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('myInfo.company.businessNo')} htmlFor="c-businessNo" error={errors.businessNo?.message}>
          {missingNo ? (
            <Input id="c-businessNo" inputMode="numeric" {...register('businessNo')} onInput={formatOnInput(formatBusinessNo)} placeholder={value.businessNo ?? '000-00-00000'} aria-invalid={!!errors.businessNo} aria-describedby="c-businessNo-note" />
          ) : (
            <Input id="c-businessNo" value={value.businessNo!} disabled readOnly aria-describedby="c-businessNo-note" />
          )}
          <p id="c-businessNo-note" className="mt-1.5 text-xs text-muted-foreground">
            {t(!missingNo ? 'myInfo.company.businessNoLocked' : value.businessNo ? 'myInfo.company.businessNoAgain' : 'myInfo.company.businessNoNew')}
          </p>
        </Field>
        <Field label={t('myInfo.company.ceo')} htmlFor="c-ceo" error={errors.ceo?.message}>
          <Input id="c-ceo" {...register('ceo')} />
        </Field>
      </div>
      <Field label={t('myInfo.company.businessType')} htmlFor="c-type" error={errors.businessType?.message}>
        <Input id="c-type" {...register('businessType')} />
      </Field>
      <Field label={t('myInfo.company.address')} htmlFor="c-address" error={errors.address?.message}>
        <Controller control={control} name="address" render={({ field }) => <AddressInput id="c-address" ref={field.ref} value={field.value} onChange={field.onChange} invalid={!!errors.address} />} />
      </Field>
    </DialogForm>
  )
}
