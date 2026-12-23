import { Download } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { FilePreview } from '@/components/file-preview'
import { Pager } from '@/components/pager'
import { ask } from '@/components/ui/ask'
import { Button } from '@/components/ui/button'
import { postJson } from '@/lib/api'
import { download } from '@/lib/download'
import { day } from '@/lib/format'
import { useApiDone, usePage } from '@/lib/hooks'
import { cn } from '@/lib/utils'
import { panel } from '../styles'
import { PAGE_SIZE, SUBMISSIONS_KEY, SUBMISSIONS_URL, useSubmissions, type Submission, type SubmissionStatus } from './submissions-data'

const p = 'adminPages.incoming.submissions'
const canPreview = (type: string) => type.startsWith('image/') || type === 'application/pdf'

/** 고객 양식 파일 목록: 엑셀은 바로 내려받고 사진·PDF는 미리보기로 본다. 처리 완료는 되돌릴 수 없다 (BE 규칙) */
export function Submissions({ status }: { status: SubmissionStatus }) {
  const { t } = useTranslation()
  const [page, setPage] = usePage(status)
  const { data, isPending, isError } = useSubmissions(status, page)
  const done = useApiDone('order.errors', SUBMISSIONS_KEY)
  const rows = data?.items ?? []

  const complete = async (s: Submission) => {
    if ((await ask({ title: t(`${p}.confirm`), desc: t(`${p}.confirmDesc`, { customer: s.customerName }), ok: t(`${p}.complete`) })) === null) return
    if (!(await done(await postJson(`${SUBMISSIONS_URL}/${s.id}/complete`, {})))) return
    toast.success(t(`${p}.completed`))
    // 마지막 쪽의 하나 남은 접수를 끝내면 그 쪽이 없어진다
    if (rows.length === 1 && page > 1) setPage(page - 1)
  }

  if (!rows.length)
    return <p className={cn(panel, 'py-16 text-center text-sm text-muted-foreground')}>{t(isPending ? `${p}.loading` : isError ? `${p}.loadError` : `${p}.empty`)}</p>

  return (
    <div className="space-y-3">
      <ul className="space-y-3">
        {rows.map((s) => {
          const url = (id: string) => `${SUBMISSIONS_URL}/${s.id}/files/${id}`
          const previews = s.files.filter((f) => canPreview(f.contentType))
          const sheets = s.files.filter((f) => !canPreview(f.contentType))
          return (
            <li key={s.id} className={cn(panel, 'space-y-4 p-5')}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <Link to={`/admin/customers/${s.accountId}`} className="font-bold hover:underline">{s.customerName}</Link>
                  <p className="text-xs text-muted-foreground">
                    {s.createdByName} · {t('adminPages.incoming.received', { at: day(s.createdAt) })}
                  </p>
                </div>
                {s.status === 'PENDING' ? (
                  <Button className="h-10 px-4 font-semibold" onClick={() => complete(s)}>{t(`${p}.complete`)}</Button>
                ) : (
                  s.handledAt && <span className="text-xs text-muted-foreground">{t(`${p}.handled`, { at: day(s.handledAt) })}</span>
                )}
              </div>
              {s.memo && <p className="rounded-xl bg-muted/60 px-4 py-3 text-sm break-words whitespace-pre-line">{s.memo}</p>}
              {sheets.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {sheets.map((f) => (
                    <Button key={f.id} variant="outline" className="h-10 max-w-full" onClick={() => download(url(f.id))}>
                      <Download />
                      <span className="truncate">{f.name}</span>
                      <span className="text-xs text-muted-foreground tabular-nums">{Math.ceil(f.sizeBytes / 1024).toLocaleString('ko-KR')} KB</span>
                    </Button>
                  ))}
                </div>
              )}
              {previews.length > 0 && (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(110px,130px))] gap-3">
                  {previews.map((f) => (
                    <FilePreview key={f.id} name={f.name} type={f.contentType} url={url(f.id)} />
                  ))}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <Pager page={page} total={data?.total ?? 0} pageSize={PAGE_SIZE} onChange={setPage} />
    </div>
  )
}
