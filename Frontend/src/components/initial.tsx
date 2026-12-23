import { cn } from '@/lib/utils'

/** 이름 첫 글자 동그라미 */
export function Initial({ name, className }: { name: string; className?: string }) {
  return (
    <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground text-xs font-bold text-background', className)}>
      {name[0]}
    </span>
  )
}
