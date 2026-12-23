import { ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Pager } from '@/components/pager'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { day } from '@/lib/format'
import { alertText, useDepositAlerts, type DepositAlert } from './data'

const VISIBLE = 3
const PAGE_SIZE = 10
const TYPE_BADGE = { correction: 'neutral', topup: 'warning', confirmed: 'success', CREDIT: 'success', DEBIT: 'warning' } as const

/** BEN이 보낸 예치금 안내. ponytail: BE에 읽음 저장이 없어 읽지 않음 표시는 뺐다 */
export function AlertsCard({
  onLink,
}: {
  onLink: (link: NonNullable<DepositAlert['link']>) => void
}) {
  const { t } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const [page, setPage] = useState(1)
  const { data } = useDepositAlerts(expanded ? page : 1, expanded ? PAGE_SIZE : VISIBLE)
  const rows = data?.items ?? []
  const total = data?.total ?? 0

  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center justify-between gap-2">
        <CardTitle>{t('deposit.alertsTitle')}</CardTitle>
        <span className="text-xs text-muted-foreground">{t('deposit.alertsDescription')}</span>
      </CardHeader>
      <CardContent className="space-y-2.5">
        {data && total === 0 && <p className="py-6 text-center text-sm text-muted-foreground">{t('deposit.noAlerts')}</p>}
        <ul className="space-y-2.5">
          {rows.map((a) => (
            <li key={a.id} className="space-y-2 rounded-xl border p-4">
              <div className="flex items-center gap-2">
                <Badge variant={TYPE_BADGE[a.direction ?? a.type]}>{t(`deposit.alertTypes.${a.direction ?? a.type}`)}</Badge>
                <span className="text-xs text-muted-foreground tabular-nums">{day(a.date)}</span>
              </div>
              <p className="text-sm leading-relaxed">{alertText(a, t)}</p>
              {a.link && (
                <button
                  type="button"
                  onClick={() => onLink(a.link!)}
                  className="flex items-center text-xs font-semibold text-primary hover:underline"
                >
                  {t(`deposit.alertLinks.${a.link}`)}
                  <ChevronRight className="size-3.5" />
                </button>
              )}
            </li>
          ))}
        </ul>
        {expanded && <Pager page={page} total={total} pageSize={PAGE_SIZE} onChange={setPage} />}
        {total > VISIBLE && (
          <Button variant="outline" className="h-10 w-full text-muted-foreground" onClick={() => setExpanded((v) => !v)}>
            {expanded ? t('deposit.fewerAlerts') : t('deposit.allAlerts')}
          </Button>
        )}
      </CardContent>
    </Card>
  )
}
