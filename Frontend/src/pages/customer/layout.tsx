import type { ParseKeys } from 'i18next'
import { CircleQuestionMark, ClipboardList, CreditCard, Factory, House, ShoppingBag, UserRound, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Navigate, Outlet, useMatches } from 'react-router'
import { AskDialog } from '@/components/ui/ask'
import { BottomTabBar, MobileHeader, Sidebar, type NavItem } from '@/components/layout/sidebar'
import { useMe } from '@/lib/me'
import { useMembershipRequests } from './members/data'
import { useCart } from './sourcing/data'
import { useMenuTour } from './tour'
import { CartLink, NotificationBell, SearchButton, TopBar } from './top-bar'

export default function CustomerLayout() {
  const { t } = useTranslation()
  const { data: requests = [] } = useMembershipRequests()
  const { data: cart = [] } = useCart()
  const { data: me, error } = useMe()
  const startTour = useMenuTour()
  const user = me ?? { name: '', company: '' }
  // 라우트 handle: title(상단 바 제목 i18n 키), hideTabBar
  const handle: { title?: string; hideTabBar?: boolean } = Object.assign({}, ...useMatches().map((m) => m.handle ?? {}))

  const menu: NavItem[] = [
    { to: '/', label: t('nav.home'), icon: House },
    { to: '/tasks', label: t('nav.tasks'), icon: ClipboardList },
    { to: '/products', label: t('nav.products'), icon: ShoppingBag },
    { to: '/factories', label: t('nav.factories'), icon: Factory },
    { to: '/deposit', label: t('nav.deposit'), icon: CreditCard },
    ...(me?.isOwner
      ? [{ to: '/members', label: t('nav.members'), icon: Users, badge: requests.length }]
      : []),
    { to: '/me', label: t('nav.myInfo'), icon: UserRound },
  ]
  // 모바일 하단 탭은 5칸까지. 내 정보는 상단 프로필 버튼, 직원 관리는 내 정보 안 링크로 들어간다
  const tabItems = menu.filter((m) => m.to !== '/me' && m.to !== '/members')

  // 로그인이 풀렸으면 로그인 화면으로 (BE API가 모두 로그인을 요구한다)
  if ((error as { status?: number } | null)?.status === 401) return <Navigate to="/login" replace />
  // 최고관리자·관리자계정은 관리자 화면으로
  if (me?.isAdmin) return <Navigate to="/admin" replace />

  return (
    <div className="flex min-h-svh">
      <Sidebar
        items={menu}
        user={user}
        footer={
          startTour && (
            <button
              type="button"
              onClick={() => startTour()}
              className="flex w-full items-center gap-3 rounded-lg px-3.5 py-3 text-left text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
            >
              <CircleQuestionMark className="size-5 shrink-0" />
              {t('nav.tourAgain')}
            </button>
          )
        }
      />
      <div className="min-w-0 flex-1">
        <TopBar title={t((handle.title ?? 'nav.home') as ParseKeys)} cartCount={cart.length} userName={user.name} />
        <MobileHeader
          user={user}
          profileTo="/me"
          extra={
            <>
              <CartLink count={cart.length} />
              <SearchButton />
              <NotificationBell />
            </>
          }
        />
        {/* 모바일은 하단 탭 바에 가리지 않도록 아래 여백 확보 */}
        <main className="mx-auto max-w-7xl px-4 pt-6 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:px-8 lg:py-7">
          <Outlet />
        </main>
      </div>
      {!handle.hideTabBar && <BottomTabBar items={tabItems} />}
      <AskDialog />
    </div>
  )
}
