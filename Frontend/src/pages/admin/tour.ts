import { driver } from 'driver.js'
import { useEffect } from 'react'
import i18n from '@/i18n'
import { useMe } from '@/lib/me'
import { baseConfig, seenKey } from '../customer/tour'
import type adminPages from '@/i18n/locales/admin-ko'

type TourKey = keyof (typeof adminPages)['tour']

/** 왼쪽 메뉴의 큰 항목(nav.tsx의 data-tour)을 위에서부터 하나씩 짚는다. 모바일은 메뉴가 창 안에 있어 안내가 없다 */
export function startAdminTour(userId: string, isSuper: boolean) {
  const items = [...document.querySelectorAll<HTMLElement>('aside [data-tour]')].filter((el) => el.checkVisibility())
  if (!items.length) return undefined
  const tour = driver({
    ...baseConfig(),
    doneBtnText: i18n.t('common.done'),
    steps: items.map((el) => {
      const key = el.dataset.tour as 'home'
      // 최고관리자에게만 보이는 하위 메뉴가 있으면 설명도 다르다
      const text = (isSuper && i18n.exists(`adminPages.tour.${key}Super`) ? `${key}Super` : key) as TourKey
      return { element: el, popover: { title: i18n.t(`admin.nav.${key}`), description: i18n.t(`adminPages.tour.${text}`), side: 'right', align: 'start' } }
    }),
    onDestroyed: (_el, _step, { reason }) => {
      // 'api'는 화면을 떠나 코드로 닫은 경우라 본 것으로 치지 않는다
      if (reason !== 'api') localStorage.setItem(seenKey(userId), '1')
    },
  })
  tour.drive()
  return tour
}

/** 처음 관리자 홈에 들어온 사람에게 안내를 한 번 띄운다 */
export function useFirstAdminTour() {
  const { data: me } = useMe()
  const userId = me?.userId
  const isSuper = me?.accountRole === 'SUPER_ADMIN'

  useEffect(() => {
    if (!userId || localStorage.getItem(seenKey(userId))) return
    const tour = startAdminTour(userId, isSuper)
    return () => tour?.destroy()
  }, [userId, isSuper])
}
