import { Autocomplete } from '@base-ui/react/autocomplete'
import { ChevronDown } from 'lucide-react'
import { useState, type Ref } from 'react'
import { Swatch } from '@/components/swatch'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

type Props = {
  value: string
  onChange: (value: string) => void
  onBlur?: () => void
  ref?: Ref<HTMLInputElement>
  options: { name: string; hex?: string }[]
  label: string
  placeholder?: string
  invalid?: boolean
  className?: string
}

/** 누르면 목록이 뜨고, 목록에 없는 값은 그대로 입력하는 칸 */
export function SuggestInput({ value, onChange, onBlur, ref, options, label, placeholder, invalid, className }: Props) {
  const [open, setOpen] = useState(false)
  const q = value.trim().toLowerCase()
  // 이미 고른 값이면 다른 값으로 바꿀 수 있게 전부 보여준다
  const shown = options.some((o) => o.name.toLowerCase() === q) ? options : options.filter((o) => o.name.toLowerCase().includes(q))

  return (
    <Autocomplete.Root
      items={shown}
      mode="none"
      itemToStringValue={(o) => o.name}
      value={value}
      onValueChange={onChange}
      open={open && shown.length > 0}
      onOpenChange={setOpen}
      openOnInputClick
    >
      <Autocomplete.InputGroup className="relative">
        <Autocomplete.Input ref={ref} onBlur={onBlur} aria-label={label} aria-invalid={invalid} placeholder={placeholder} render={<Input className={cn('sm:pr-8', className)} />} />
        <Autocomplete.Trigger tabIndex={-1} aria-label={label} className="absolute inset-y-0 right-0 hidden w-8 items-center justify-center text-muted-foreground sm:flex">
          <ChevronDown className="size-4" />
        </Autocomplete.Trigger>
      </Autocomplete.InputGroup>
      <Autocomplete.Portal>
        <Autocomplete.Positioner sideOffset={4} align="start" className="isolate z-50">
          <Autocomplete.Popup className="max-h-[min(16rem,var(--available-height))] w-(--anchor-width) min-w-36 overflow-y-auto rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10">
            <Autocomplete.List>
              {(o: Props['options'][number]) => (
                <Autocomplete.Item key={o.name} value={o} className="flex cursor-default items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground">
                  {o.hex && <Swatch hex={o.hex} />}
                  {o.name}
                </Autocomplete.Item>
              )}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  )
}
