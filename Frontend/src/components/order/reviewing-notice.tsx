import { Clock } from 'lucide-react'
import { useTranslation } from 'react-i18next'

/** 승인 전 오더의 "확인 중" 안내 */
export function ReviewingNotice() {
  const { t } = useTranslation()
  return (
    <div className="flex items-center gap-3.5 rounded-xl bg-accent px-4 py-4">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-card text-primary">
        <Clock className="size-5" />
      </span>
      <div className="min-w-0">
        <div className="text-sm font-bold">{t('tasks.reviewing.title')}</div>
        <div className="mt-0.5 text-xs text-muted-foreground">{t('tasks.reviewing.description')}</div>
      </div>
    </div>
  )
}
