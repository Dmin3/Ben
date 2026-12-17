import { useTranslation } from 'react-i18next'
import { Badge } from '@/components/ui/badge'
import { KIND_BADGE, type OrderKind } from './steps'

/** 오더 종류 배지: 생산 · 사입 · 물류 */
export function KindBadge({ kind }: { kind: OrderKind }) {
  const { t } = useTranslation()
  return <Badge variant={KIND_BADGE[kind]}>{t(`order.kinds.${kind}`)}</Badge>
}
