import { Swatch } from '@/components/swatch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { optionLabel } from '@/lib/options'

/** 컬러·사이즈 고르기. value가 비면 placeholder(라벨)를 보인다 */
export function Choose({ value, options, onChange, label, swatch }: { value: string; options: string[]; onChange: (v: string) => void; label: string; swatch?: (v: string) => string }) {
  const items = options.map((o) => ({ value: o, label: optionLabel(o) }))
  return (
    <Select items={items} value={value || null} onValueChange={(v) => v && onChange(v as string)}>
      <SelectTrigger aria-label={label} className="w-full bg-card data-[size=default]:h-10">
        <span className="flex items-center gap-2">
          {swatch && value && <Swatch hex={swatch(value)} />}
          <SelectValue placeholder={label} />
        </span>
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o} value={o}>
            {swatch && <Swatch hex={swatch(o)} />}
            {optionLabel(o)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
