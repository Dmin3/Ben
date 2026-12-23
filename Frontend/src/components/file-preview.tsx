import { Download, FileText } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { PdfPages } from '@/components/pdf-pages'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { download } from '@/lib/download'

const MAX_PAGES = 5 // 쪽이 아주 많은 PDF로 화면이 느려지지 않게

function FileThumb({ type, url }: { type: string; url: string }) {
  const icon = <FileText className="absolute inset-0 m-auto size-9 text-muted-foreground" />
  return (
    <span className="relative block aspect-square overflow-hidden rounded-xl border bg-muted transition-opacity group-hover:opacity-80">
      {type.startsWith('image/') ? (
        <img src={url} alt="" loading="lazy" className="size-full object-cover" />
      ) : type === 'application/pdf' ? (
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

/** 파일 하나: 사진과 PDF(첫 쪽)를 미리보기로 보이고, 누르면 크게 본다. 다운로드는 크게 본 창에서 */
export function FilePreview({ name, type, url }: { name: string; type: string; url: string }) {
  const { t } = useTranslation()
  const note = (text: string) => <p className="py-10 text-center text-sm text-muted-foreground">{text}</p>
  const noPreview = note(t('common.file.noPreview'))

  return (
    <Dialog>
      <DialogTrigger
        aria-label={t('common.viewLarge', { name })}
        className="group w-full min-w-0 rounded-xl text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <FileThumb type={type} url={url} />
        <span className="mt-1.5 block truncate text-xs text-muted-foreground">{name}</span>
      </DialogTrigger>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="truncate pr-8 leading-snug">{name}</DialogTitle>
        </DialogHeader>
        {type.startsWith('image/') ? (
          <img src={url} alt={name} className="mx-auto max-h-[65svh] max-w-full rounded-lg object-contain" />
        ) : type === 'application/pdf' ? (
          // 쪽만 스크롤하고 제목·닫기·다운로드는 늘 보이게 둔다
          <div className="min-h-0 flex-1 overflow-y-auto rounded-lg">
            <PdfPages
              url={url}
              width={1200}
              max={MAX_PAGES}
              more={note(t('common.file.pdfCut', { count: MAX_PAGES }))}
              fallback={noPreview}
              className="min-h-[50svh] space-y-3 rounded-lg bg-muted p-2 sm:p-3"
            />
          </div>
        ) : (
          noPreview
        )}
        <DialogFooter>
          <Button className="h-10 px-5 font-semibold" onClick={() => download(url)}>
            <Download /> {t('common.file.download')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
