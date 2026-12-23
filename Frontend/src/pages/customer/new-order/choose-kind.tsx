import { ChevronRight, Factory, Truck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { KIND_STEPS } from '@/components/order/steps'

const KINDS = [
  { kind: 'production', icon: Factory },
  { kind: 'logistics', icon: Truck },
] as const

/** 새 오더 첫 화면: 생산(공장에서 새로 만들기)인지 물류(가진 물건 보내기)인지 고른다. 사입은 장바구니로 주문 */
export default function ChooseKind() {
  const { t } = useTranslation()
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-[22px] font-bold">{t('newOrder.choose.title')}</h1>
      <p className="mt-1 text-sm text-muted-foreground">{t('newOrder.choose.desc')}</p>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {KINDS.map(({ kind, icon: Icon }) => (
          <Link key={kind} to={`/orders/new/${kind}`} className="flex flex-col gap-3 rounded-2xl bg-card p-5 ring-1 ring-border transition hover:ring-2 hover:ring-primary">
            <div className="flex items-center justify-between">
              <span className="flex size-11 items-center justify-center rounded-xl bg-primary-soft text-accent-foreground">
                <Icon className="size-5" />
              </span>
              <ChevronRight className="size-5 text-muted-foreground" />
            </div>
            <span className="text-lg font-bold">{t(`newOrder.choose.${kind}.title`)}</span>
            <p className="text-sm text-muted-foreground">{t(`newOrder.choose.${kind}.desc`)}</p>
            <p className="text-xs text-subtle-foreground">{KIND_STEPS[kind].map((s) => t(`order.steps.${s}`)).join(' → ')}</p>
          </Link>
        ))}
      </div>

      <p className="mt-4 text-xs text-muted-foreground">
        {t('newOrder.choose.purchaseHint')}{' '}
        <Link to="/products/sourcing" className="font-semibold text-primary hover:underline">{t('newOrder.choose.purchaseLink')}</Link>
      </p>
    </div>
  )
}
