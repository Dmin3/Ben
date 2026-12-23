import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Thumb } from '@/components/thumb'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

/** 누르면 크게 보이는 작은 사진(썸네일, original이면 원본). 부모 칸을 꽉 채운다. 사진이 여러 장이면 버튼이나 ← → 키로 넘겨 본다 */
export function PhotoZoom({ photos, index, original }: { photos: { src: string; name: string }[]; index: number; original?: boolean }) {
  const { t } = useTranslation()
  const [at, setAt] = useState(index)
  const shown = photos[at] ?? photos[index]
  const many = photos.length > 1
  const move = (by: number) => setAt((n) => (n + by + photos.length) % photos.length)
  const arrow = 'absolute top-1/2 -translate-y-1/2 rounded-full bg-black/55 p-2 text-white hover:bg-black/75 focus-visible:ring-2 focus-visible:ring-ring'

  return (
    <Dialog onOpenChange={(open) => open && setAt(index)}>
      <DialogTrigger aria-label={t('common.viewLarge', { name: photos[index].name })} className="size-full cursor-zoom-in outline-none focus-visible:opacity-70">
        {original ? <img src={photos[index].src} alt="" loading="lazy" className="size-full object-cover" /> : <Thumb src={photos[index].src} />}
      </DialogTrigger>
      <DialogContent
        className="pb-5 sm:max-w-3xl"
        onKeyDown={(e) => {
          if (many && e.key === 'ArrowLeft') move(-1)
          if (many && e.key === 'ArrowRight') move(1)
        }}
      >
        <DialogHeader>
          <DialogTitle className="truncate pr-8 leading-snug">{shown.name}</DialogTitle>
        </DialogHeader>
        {/* 높이를 고정해서 사진 크기가 달라도 화살표가 제자리에 있게 한다 */}
        <div className="relative flex h-[60svh] items-center justify-center">
          <img src={shown.src} alt={shown.name} className="max-h-full max-w-full rounded-lg object-contain" />
          {many && (
            <>
              <button type="button" aria-label={t('common.prevPhoto')} onClick={() => move(-1)} className={cn(arrow, 'left-1')}>
                <ChevronLeft className="size-5" />
              </button>
              <button type="button" aria-label={t('common.nextPhoto')} onClick={() => move(1)} className={cn(arrow, 'right-1')}>
                <ChevronRight className="size-5" />
              </button>
            </>
          )}
        </div>
        {many && <p className="text-center text-xs text-muted-foreground tabular-nums">{photos.indexOf(shown) + 1} / {photos.length}</p>}
      </DialogContent>
    </Dialog>
  )
}
