import { Download, Upload } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { FilePicker } from '@/components/file-picker'
import { buttonVariants } from '@/components/ui/button'
import { putJson } from '@/lib/api'
import { readCertificate, type CertificateFields } from '@/lib/business-certificate'
import { download } from '@/lib/download'
import { useSaveMyInfo, type Certificate } from './data'
import { InfoRow } from './info-parts'

const URL = '/api/my-info/company/certificate'
const TYPES = 'application/pdf,image/jpeg,image/png,image/webp'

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
  const [busy, setBusy] = useState(false)

  const pick = async (file: File) => {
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
          <FilePicker
            accept={TYPES}
            multiple={false}
            disabled={busy}
            label={t(certificate ? 'myInfo.company.changeFileAria' : 'myInfo.company.uploadFileAria')}
            onFiles={([file]) => pick(file)}
            className={buttonVariants({ variant: 'outline', size: 'sm' })}
          >
            <Upload /> {t(certificate ? 'myInfo.company.changeFile' : 'myInfo.company.uploadFile')}
          </FilePicker>
          <p className="mt-1.5 text-xs text-muted-foreground">{t('myInfo.company.certificateHint')}</p>
        </div>
      )}
    </InfoRow>
  )
}
