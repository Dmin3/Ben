import { useTranslation } from 'react-i18next'
import { FileSpreadsheet, FileText, Upload, X } from 'lucide-react'
import { useCallback, useState } from 'react'
import { Controller, useFormContext } from 'react-hook-form'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { Field } from '@/components/form/field'
import { FilePicker } from '@/components/file-picker'
import { Section } from './form-parts'
import type { NewOrderForm } from './schema'

// BE 주문 첨부: PDF·JPG·PNG·WebP, 파일당 10MB, 오더당 10개
const ACCEPT = 'application/pdf,image/jpeg,image/png,image/webp'
const MAX_FILES = 10

/** 첨부 파일 타일. 이미지는 썸네일, 그 외(PDF, 엑셀)와 미리보기 불가 이미지(HEIC 등)는 아이콘 */
function FileTile({ file, onRemove }: { file: File; onRemove: () => void }) {
  const { t } = useTranslation()
  const [broken, setBroken] = useState(false)

  // 미리보기용 임시 URL. 이미지가 화면에서 빠지면 해제해서 메모리 누수를 막는다 (React 19 ref 정리 함수)
  const previewRef = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img) return
      const url = URL.createObjectURL(file)
      img.src = url
      return () => URL.revokeObjectURL(url)
    },
    [file],
  )

  const Icon = /\.(xlsx?|csv)$/i.test(file.name) ? FileSpreadsheet : FileText

  return (
    <li className="w-24">
      <div className="relative size-24 overflow-hidden rounded-lg border bg-muted">
        {file.type.startsWith('image/') && !broken ? (
          <img ref={previewRef} alt={file.name} onError={() => setBroken(true)} className="size-full object-cover" />
        ) : (
          <div className="flex size-full items-center justify-center text-primary">
            <Icon className="size-8" />
          </div>
        )}
        <button
          type="button"
          aria-label={t('newOrder.fields.deleteFile', { name: file.name })}
          onClick={onRemove}
          className="absolute top-1 right-1 rounded-full bg-black/55 p-1 text-white hover:bg-black/75"
        >
          <X className="size-3" />
        </button>
      </div>
      <div className="mt-1 truncate text-[11px] text-muted-foreground" title={file.name}>
        {file.name}
      </div>
    </li>
  )
}

/** editing: 첨부는 오더 상세의 첨부 탭에서 바로 올리고 지우므로 뺀다 */
export function SpecSection({ editing }: { editing?: boolean }) {
  const { t } = useTranslation()
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<NewOrderForm>()

  return (
    <Section step={2} title={t('newOrder.sections.spec.title')} description={t('newOrder.sections.spec.description')}>
      {!editing && <Controller
        control={control}
        name="files"
        render={({ field }) => {
          return (
            <Field label={t('newOrder.fields.files')} required error={errors.files?.message}>
              <FilePicker
                accept={ACCEPT}
                room={MAX_FILES - field.value.length}
                inputRef={field.ref}
                label={t('newOrder.fields.uploadAria')}
                onFiles={(files) => field.onChange([...field.value, ...files])}
                className={cn(
                  'flex items-center gap-4 rounded-xl border border-dashed bg-muted/60 px-5 py-4 transition-colors hover:bg-accent',
                  errors.files && 'border-destructive',
                )}
              >
                <Upload className="size-6 text-primary" />
                <div>
                  <div className="text-sm font-semibold">{t('newOrder.fields.uploadTitle')}</div>
                  <div className="text-xs text-muted-foreground">{t('newOrder.fields.uploadDescription')}</div>
                </div>
              </FilePicker>

              {field.value.length > 0 && (
                <ul className="flex flex-wrap gap-3 pt-1">
                  {field.value.map((file, i) => (
                    <FileTile
                      key={`${file.name}-${file.lastModified}-${i}`}
                      file={file}
                      onRemove={() => field.onChange(field.value.filter((_, j) => j !== i))}
                    />
                  ))}
                </ul>
              )}
            </Field>
          )
        }}
      />}

      <Field
        label={t('newOrder.fields.memo')}
        htmlFor="memo"
        error={errors.memo?.message}
        hint={<span className="ml-1 font-normal text-destructive">{t('newOrder.fields.memoHint')}</span>}
      >
        <Textarea
          id="memo"
          rows={6}
          placeholder={t('newOrder.fields.memoPlaceholder')}
          className="bg-card"
          {...register('memo')}
          aria-invalid={!!errors.memo}
        />
      </Field>
    </Section>
  )
}
