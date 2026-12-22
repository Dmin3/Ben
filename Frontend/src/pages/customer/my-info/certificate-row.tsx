import { Download, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { putJson } from '@/lib/api'
import { readCertificate, type CertificateFields } from '@/lib/business-certificate'
import { download } from '@/lib/download'
import { useErrorToast } from '@/lib/hooks'
import { useSaveMyInfo, type Certificate } from './data'
import { InfoRow } from './info-parts'

const URL = '/api/my-info/company/certificate'
const TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
const MAX_BYTES = 10 * 1024 * 1024 // BE 첨부 한도

// ponytail: 업로드 API가 아직 없어 개발 서버에서만 버튼을 보여 준다. BE에 API가 생기면 이 상수를 지운다
const UPLOAD_READY = import.meta.env.DEV

/** 사업자등록증: 회사당 1개, 다시 올리면 교체. 직원 계정은 등록 여부만 본다. PDF에서 읽은 값은 onRead로 넘긴다 */
export function CertificateRow({
  certificate,
  canEdit,
  onRead,
}: {
  certificate: Certificate | null
  canEdit: boolean
  onRead: (fields: CertificateFields) => void
}) {
  const { t } = useTranslation()
  const save = useSaveMyInfo()
  const toastError = useErrorToast('myInfo.errors')
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)

  const pick = async (file: File | undefined) => {
    if (input.current) input.current.value = '' // 같은 파일을 다시 골라도 onChange가 불리게
    if (!file) return
    if (!TYPES.includes(file.type)) return toastError('INVALID_FILE_TYPE')
    if (file.size > MAX_BYTES) return toastError('FILE_TOO_LARGE')
    const body = new FormData()
    body.append('file', file)
    setBusy(true)
    if (await save(putJson(URL, body))) toast.success(t('myInfo.company.certificateSaved'))
    if (file.type === 'application/pdf') {
      const fields = await readCertificate(file)
      if (Object.keys(fields).length) onRead(fields)
      else toast.info(t('myInfo.company.certificateUnread'))
    }
    setBusy(false)
  }

  return (
    <InfoRow label={t('myInfo.company.certificate')}>
      {canEdit && certificate ? (
        <button type="button" onClick={() => download(URL)} className="inline-flex max-w-full items-center gap-1.5 text-left hover:text-primary">
          <Download className="size-4 shrink-0" />
          <span className="min-w-0 break-all">{certificate.name}</span>
        </button>
      ) : (
        t(certificate ? 'myInfo.company.certificateDone' : 'myInfo.company.certificateNone')
      )}
      {canEdit && UPLOAD_READY && (
        <div className="mt-2">
          <input ref={input} type="file" hidden accept={TYPES.join()} onChange={(e) => pick(e.target.files?.[0])} />
          <Button
            variant="outline"
            size="sm"
            disabled={busy}
            aria-label={t(certificate ? 'myInfo.company.changeFileAria' : 'myInfo.company.uploadFileAria')}
            onClick={() => input.current?.click()}
          >
            <Upload /> {t(certificate ? 'myInfo.company.changeFile' : 'myInfo.company.uploadFile')}
          </Button>
          <p className="mt-1.5 text-xs text-muted-foreground">{t('myInfo.company.certificateHint')}</p>
        </div>
      )}
    </InfoRow>
  )
}
