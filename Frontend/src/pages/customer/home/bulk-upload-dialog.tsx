import { zodResolver } from '@hookform/resolvers/zod'
import { FileSpreadsheet, X } from 'lucide-react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { FilePicker } from '@/components/file-picker'
import { FieldError } from '@/components/form/field'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { postJson } from '@/lib/api'
import { useErrorToast } from '@/lib/hooks'
import { bulkUploadSchema, type BulkUploadForm } from './schema'

/**
 * 엑셀로 일괄 등록: 고객사 자체 양식 파일을 그대로 올리고 메모를 남긴다 (POST /api/order-submissions).
 * BEN 담당자가 관리자 "신규 오더 확인"의 "고객 양식 파일"에서 보고 처리한다
 */
export function BulkUploadDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation()
  const toastError = useErrorToast('bulkUpload.errors')
  const { register, control, setValue, reset, handleSubmit, formState: { errors, isSubmitting, isSubmitted } } = useForm<BulkUploadForm>({
    resolver: zodResolver(bulkUploadSchema),
    defaultValues: { files: [], memo: '' },
  })
  const files = useWatch({ control, name: 'files' })
  const setFiles = (next: File[]) => setValue('files', next, { shouldValidate: isSubmitted })

  const close = (next: boolean) => {
    if (isSubmitting) return // 보내는 중에 닫으면 접수됐는지 알 수 없다
    onOpenChange(next)
    if (!next) reset()
  }
  const submit = handleSubmit(async (v) => {
    const body = new FormData()
    v.files.forEach((f) => body.append('files', f))
    body.append('memo', v.memo)
    const res = await postJson('/api/order-submissions', body)
    if (!res.ok) return toastError(res.code)
    toast.success(t('bulkUpload.submitted'))
    onOpenChange(false)
    reset()
  })

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('home.excelUpload')}</DialogTitle>
          <DialogDescription>{t('bulkUpload.description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-1.5">
          <FilePicker
            accept=".xlsx,.xls,.csv,.pdf,.jpg,.jpeg,.png,.webp"
            room={10 - files.length}
            disabled={isSubmitting}
            onFiles={(picked) => setFiles([...files, ...picked.filter((f) => !files.some((x) => x.name === f.name))])}
            className="flex flex-col items-center gap-1 rounded-xl border border-dashed py-6 text-center text-[13px] text-muted-foreground hover:bg-muted/50"
          >
            <FileSpreadsheet className="size-6" />
            <span className="font-semibold text-foreground">{t('bulkUpload.choose')}</span>
            {t('bulkUpload.chooseHint')}
          </FilePicker>
          <FieldError error={errors.files?.message} />
        </div>

        {files.length > 0 && (
          <ul className="space-y-1.5">
            {files.map((f) => (
              <li key={f.name} className="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{f.name}</span>
                <span className="text-xs text-muted-foreground tabular-nums">{Math.ceil(f.size / 1024).toLocaleString('ko-KR')} KB</span>
                <button
                  type="button"
                  disabled={isSubmitting}
                  aria-label={t('newOrder.fields.deleteFile', { name: f.name })}
                  onClick={() => setFiles(files.filter((x) => x !== f))}
                  className="rounded p-0.5 text-muted-foreground hover:bg-card hover:text-foreground"
                >
                  <X className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <label className="block space-y-1.5 text-[13px] font-semibold">
          {t('bulkUpload.memo')}
          <Textarea rows={3} {...register('memo')} aria-invalid={!!errors.memo} placeholder={t('bulkUpload.memoPlaceholder')} />
          <FieldError error={errors.memo?.message} />
        </label>

        <DialogFooter>
          <DialogClose render={<Button type="button" variant="outline" className="h-10 px-4" disabled={isSubmitting} />}>{t('common.cancel')}</DialogClose>
          <Button className="h-10 px-5 font-semibold" disabled={isSubmitting} onClick={submit}>
            {t('bulkUpload.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
