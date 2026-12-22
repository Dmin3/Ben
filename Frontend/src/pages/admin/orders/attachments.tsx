import { Download, FileText } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { PdfPages } from '@/components/pdf-pages'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { download } from '@/lib/download'
import { fileUrl, type OrderFile } from '@/lib/orders'

const MAX_PAGES = 5 // 쪽이 아주 많은 PDF로 화면이 느려지지 않게

function Thumb({ file, url }: { file: OrderFile; url: string }) {
  const icon = <FileText className="absolute inset-0 m-auto size-9 text-muted-foreground" />
  return (
    <span className="relative block aspect-square overflow-hidden rounded-xl border bg-muted transition-opacity group-hover:opacity-80">
      {file.type.startsWith('image/') ? (
        <img src={url} alt="" loading="lazy" className="size-full object-cover" />
      ) : file.type === 'application/pdf' ? (
        <>
          <PdfPages url={url} width={320} max={1} fallback={icon} className="min-h-full" />
          <span className="absolute bottom-1.5 left-1.5 rounded bg-destructive px-1.5 py-0.5 text-[10px] font-bold text-white">PDF</span>
        </>
      ) : (
        icon
      )}
    </span>
  )
}

/** 오더 첨부: 사진과 PDF(첫 쪽)를 미리보기로 보이고, 누르면 크게 본다. 다운로드는 크게 본 창에서 */
export function Attachments({ orderId, files }: { orderId: string; files: OrderFile[] }) {
  const { t } = useTranslation()
  const note = (text: string) => <p className="py-10 text-center text-sm text-muted-foreground">{text}</p>

  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-3">
      {files.map((f) => {
        const url = fileUrl(orderId, f.id, true)
        const noPreview = note(t('adminPages.noPreview'))
        return (
          <Dialog key={f.id}>
            <DialogTrigger
              aria-label={t('adminPages.viewLarge', { name: f.name })}
              className="group min-w-0 rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Thumb file={f} url={url} />
              <span className="mt-1.5 block truncate text-xs text-muted-foreground">{f.name}</span>
            </DialogTrigger>
            <DialogContent className="sm:max-w-3xl">
              <DialogHeader>
                <DialogTitle className="truncate pr-8 leading-snug">{f.name}</DialogTitle>
              </DialogHeader>
              {f.type.startsWith('image/') ? (
                <img src={url} alt={f.name} className="mx-auto max-h-[65svh] max-w-full rounded-lg object-contain" />
              ) : f.type === 'application/pdf' ? (
                // 쪽만 스크롤하고 제목·닫기·다운로드는 늘 보이게 둔다
                <div className="min-h-0 flex-1 overflow-y-auto rounded-lg">
                  <PdfPages
                    url={url}
                    width={1200}
                    max={MAX_PAGES}
                    more={note(t('adminPages.pdfCut', { count: MAX_PAGES }))}
                    fallback={noPreview}
                    className="min-h-[50svh] space-y-3 rounded-lg bg-muted p-2 sm:p-3"
                  />
                </div>
              ) : (
                noPreview
              )}
              <DialogFooter>
                <Button className="h-10 px-5 font-semibold" onClick={() => download(url)}>
                  <Download /> {t('adminPages.download')}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )
      })}
    </div>
  )
}
