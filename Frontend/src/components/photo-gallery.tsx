import { ImageIcon } from 'lucide-react'
import { useState } from 'react'
import { PhotoZoom } from '@/components/photo-zoom'
import { Thumb } from '@/components/thumb'
import { cn } from '@/lib/utils'

/** 큰 사진 하나와 그 아래 작은 사진들. 작은 사진을 누르면 큰 사진이 바뀌고, 큰 사진을 누르면 크게 본다 */
export function PhotoGallery({ photos, className, original }: { photos: { src: string; name: string }[]; /** 큰 사진 칸 */ className?: string; /** 큰 사진을 원본으로 */ original?: boolean }) {
  const [at, setAt] = useState(0)
  const index = photos[at] ? at : 0
  return (
    <div className="space-y-2">
      <div className={cn('flex aspect-square items-center justify-center overflow-hidden rounded-xl bg-muted text-subtle-foreground', className)}>
        {photos.length ? <PhotoZoom photos={photos} index={index} original={original} /> : <ImageIcon className="size-6" />}
      </div>
      {photos.length > 1 && (
        <div className="grid grid-cols-5 gap-1.5">
          {photos.map((photo, i) => (
            <button
              key={photo.src}
              type="button"
              aria-label={photo.name}
              aria-pressed={i === index}
              onClick={() => setAt(i)}
              className={cn('aspect-square overflow-hidden rounded-lg ring-1 ring-border', i === index && 'ring-2 ring-primary')}
            >
              <Thumb src={photo.src} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
