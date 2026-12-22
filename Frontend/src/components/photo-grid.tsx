import { ImagePlus, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { FilePicker } from '@/components/file-picker'
import { PhotoZoom } from '@/components/photo-zoom'
import { ask } from '@/components/ui/ask'

const max = 10 // BE 한도: 제작상품·사입 모두 상품당 10장

/** 상품 사진 칸: 누르면 크게 보기, 지우기(확인 후), 넓은 칸에 끌어다 놓거나 눌러서 여러 장 고르기. 첫 장이 대표 */
export function PhotoGrid({
  photos,
  maxMB,
  busy,
  onAdd,
  onRemove,
}: {
  photos: { id: string; src: string; name: string }[]
  maxMB: number
  busy?: boolean
  onAdd: (files: File[]) => void
  onRemove: (index: number) => void
}) {
  const { t } = useTranslation()
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2 empty:hidden">
        {photos.map((photo, i) => (
          <div key={photo.id} className="relative size-24 overflow-hidden rounded-xl bg-muted">
            <PhotoZoom photos={photos} index={i} />
            {i === 0 && <span className="pointer-events-none absolute top-1.5 left-1.5 rounded bg-foreground px-1.5 py-0.5 text-[10px] font-bold text-background">{t('common.upload.main')}</span>}
            <button
              type="button"
              aria-label={t('common.upload.removePhoto')}
              disabled={busy}
              onClick={async () => {
                if ((await ask({ title: t('common.upload.removePhotoConfirm'), ok: t('common.delete'), danger: true })) !== null) onRemove(i)
              }}
              className="absolute top-1.5 right-1.5 rounded-full bg-black/60 p-0.5 text-white hover:bg-black/80"
            >
              <X className="size-3" />
            </button>
          </div>
        ))}
      </div>
      {photos.length < max && (
        <FilePicker
          accept="image/jpeg,image/png,image/webp"
          maxMB={maxMB}
          room={max - photos.length}
          disabled={busy}
          label={t('common.upload.addPhoto')}
          onFiles={onAdd}
          className="flex min-h-32 w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed bg-muted/60 p-4 text-center text-primary transition-colors hover:bg-accent"
        >
          <ImagePlus className="size-6" />
          <span className="text-sm font-semibold">{t('common.upload.addPhoto')}</span>
          <span className="text-xs text-muted-foreground">{t('common.upload.drop')}</span>
        </FilePicker>
      )}
      <p className="text-xs text-muted-foreground tabular-nums">{photos.length} / {max}</p>
    </div>
  )
}
