import { useTranslation } from 'react-i18next'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import type { MyInfo } from './data'

/** BEN 관리자가 고객 상세에서 배정한다. 고객은 보기만 한다 */
export function BenManagerCard({ manager }: { manager: MyInfo['benManager'] }) {
  const { t } = useTranslation()
  return (
    <Card id="my-info-manager">
      <CardHeader>
        <CardTitle>{t('myInfo.manager.title')}</CardTitle>
      </CardHeader>
      <CardContent>
        {manager ? (
          <div className="flex items-center gap-3 rounded-xl bg-muted px-4 py-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ink font-bold text-white">
              {manager.name[0]}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold">
                {manager.name} {manager.title}
              </div>
              <div className="text-[13px] text-muted-foreground">{manager.description ?? manager.phone ?? manager.email}</div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">{t('myInfo.manager.none')}</p>
        )}
      </CardContent>
    </Card>
  )
}
