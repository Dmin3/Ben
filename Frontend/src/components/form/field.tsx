import { useTranslation } from 'react-i18next'
import type { ParseKeys } from 'i18next'
import type { ReactNode } from 'react'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

/** 칸 아래 빨간 에러 문구. error는 번역 키 (zod 스키마의 메시지) */
export function FieldError({ error, className }: { error?: string; className?: string }) {
  const { t } = useTranslation()
  return error ? <p role="alert" className={cn('text-xs font-normal text-destructive', className)}>{t(error as ParseKeys)}</p> : null
}

/** 라벨 + 입력 + 에러 메시지. error는 번역 키 (zod 스키마의 메시지) */
export function Field({
  label,
  htmlFor,
  required,
  hint,
  error,
  className,
  children,
}: {
  label: string
  htmlFor?: string
  required?: boolean
  hint?: ReactNode
  error?: string
  className?: string
  children: ReactNode
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={htmlFor} className="flex-wrap gap-1 text-[13px] font-semibold">
        {label}
        {required && <span className="text-destructive">*</span>}
        {hint}
      </Label>
      {children}
      <FieldError error={error} />
    </div>
  )
}
