import { useState, type ComponentProps } from 'react'
import { Input } from '@/components/ui/input'

const toNum = (v: string) => Number(v.replace(/[^\d.-]/g, '')) || 0

/** 정산 숫자 칸. 입력하는 동안은 적은 글자를 그대로 두어 "5."이나 "-"가 지워지지 않게 하고, 벗어나면 서식을 입힌다 */
export function NumberInput({
  value,
  format = (v) => (v ? String(v) : ''),
  onChange,
  ...props
}: { value: number; format?: (v: number) => string; onChange?: (v: number) => void } & Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'onBlur'>) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <Input
      inputMode="decimal"
      {...props}
      value={draft ?? format(value)}
      onChange={(e) => {
        setDraft(e.target.value)
        onChange?.(toNum(e.target.value))
      }}
      onBlur={() => setDraft(null)}
    />
  )
}
