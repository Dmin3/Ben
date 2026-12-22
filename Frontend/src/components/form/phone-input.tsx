import type { ComponentProps } from 'react'
import { Input } from '@/components/ui/input'
import { formatOnInput, formatPhone } from '@/lib/format'

/** 전화번호 칸: 숫자만 쳐도 하이픈이 붙는다 */
export function PhoneInput(props: Omit<ComponentProps<typeof Input>, 'type' | 'onInput'>) {
  return (
    <Input inputMode="numeric" autoComplete="tel" placeholder="010-0000-0000" {...props} type="tel" onInput={formatOnInput(formatPhone)} />
  )
}
