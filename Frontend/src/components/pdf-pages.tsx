import { useEffect, useRef, useState } from 'react'
import { openPdf } from '@/lib/pdf'
import { cn } from '@/lib/utils'

/** PDF를 그림으로 그린다. 앞에서부터 max쪽까지, 가로 width 픽셀. 더 있으면 more, 못 열면 fallback을 보여 준다 */
export function PdfPages({
  url,
  width,
  max,
  more,
  fallback,
  className,
}: {
  url: string
  width: number
  max: number
  more?: React.ReactNode
  fallback: React.ReactNode
  className?: string
}) {
  const box = useRef<HTMLDivElement>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'cut' | 'error'>('loading')

  useEffect(() => {
    let stopped = false
    let task: Awaited<ReturnType<typeof openPdf>> | undefined
    const draw = async () => {
      const res = await fetch(url)
      if (!res.ok) throw new Error(String(res.status))
      const data = await res.arrayBuffer()
      if (stopped) return
      task = await openPdf(data)
      if (stopped) return void task.destroy()
      const doc = await task.promise
      if (!doc.numPages) throw new Error('empty pdf')
      box.current?.replaceChildren()
      for (let n = 1; n <= Math.min(doc.numPages, max); n++) {
        const page = await doc.getPage(n)
        const viewport = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width })
        const canvas = Object.assign(document.createElement('canvas'), { width: viewport.width, height: viewport.height, className: 'block w-full bg-white' })
        if (stopped) return
        box.current?.append(canvas)
        await page.render({ canvas, viewport }).promise
        if (n === 1 && !stopped) setState(doc.numPages > max ? 'cut' : 'ready')
      }
    }
    draw().catch(() => !stopped && setState('error'))
    return () => {
      stopped = true
      void task?.destroy()
    }
  }, [url, width, max])

  if (state === 'error') return fallback
  return (
    <>
      <div ref={box} className={cn(className, state === 'loading' && 'animate-pulse bg-muted')} />
      {state === 'cut' && more}
    </>
  )
}
