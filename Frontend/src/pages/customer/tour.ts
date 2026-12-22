import { driver, type Config } from 'driver.js'
import 'driver.js/dist/driver.css'
import { useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router'
import i18n from '@/i18n'
import { useMe } from '@/lib/me'
import './tour.css'

const STEPS = [
  { to: '/', key: 'home' },
  { to: '/tasks', key: 'tasks' },
  { to: '/products', key: 'products' },
  { to: '/factories', key: 'factories' },
  { to: '/deposit', key: 'deposit' },
  { to: '/members', key: 'members' }, // 메인 계정의 사이드바에만 있다
  { to: '/me', key: 'myInfo' },
] as const

// 데스크톱은 사이드바, 모바일은 하단 탭(내 정보는 상단 프로필). 지금 화면에 보이는 쪽을 짚는다
const menuLink = (to: string) => () =>
  [...document.querySelectorAll(`nav a[href="${to}"], header a[href="/me"][href="${to}"]`)].find((el) => el.checkVisibility())!

// ponytail: 본 기록은 브라우저에만 남는다. 다른 기기에서도 한 번만 보이게 하려면 BE에 저장 칸이 필요하다
export const seenKey = (userId: string) => `ben.menuTour.${userId}`

/** 모든 안내가 같이 쓰는 모양과 버튼. skipToLast면 건너뛰기가 끝내는 대신 마지막 단계로 간다 */
export const baseConfig = (skipToLast = false): Config => ({
  popoverClass: 'menu-tour',
  stagePadding: 4,
  stageRadius: 10,
  overlayClickBehavior: 'none', // 바깥을 잘못 눌러 안내가 끝나지 않게
  disableActiveInteraction: true,
  showProgress: true,
  progressText: '{{current}} / {{total}}',
  nextBtnText: i18n.t('home.tour.next'),
  prevBtnText: i18n.t('home.tour.prev'),
  closeBtnLabel: i18n.t('common.close'),
  // 카드가 상단 바에 가린 채로 짚이지 않게 한다 (여백은 tour.css)
  onHighlightStarted: (el) => el?.scrollIntoView({ block: 'nearest' }),
  // driver.js에 건너뛰기 버튼이 없어 직접 넣는다. 보통은 X와 같은 동작. 마지막 단계는 끝내는 버튼이 있어 뺀다
  onPopoverRender: ({ footerButtons, closeButton }, { driver: d }) => {
    if (d.isLastStep()) return
    const skip = document.createElement('button')
    skip.type = 'button'
    skip.className = 'driver-popover-footer-btn menu-tour-skip'
    skip.textContent = i18n.t('home.tour.skip')
    skip.onclick = () => (skipToLast ? d.moveTo(d.getConfig().steps!.length - 1) : closeButton.click())
    footerButtons.prepend(skip)
  },
})

const SETUP_CARDS = ['company', 'address', 'contact'] as const

/** 열려 있던 입력 창이 닫히면 한 번 부른다 */
function onDialogClosed(run: () => void) {
  let opened = false
  const observer = new MutationObserver(() => {
    const open = !!document.querySelector('[data-slot="dialog-content"]')
    if (open) opened = true
    else if (opened) {
      observer.disconnect()
      run()
    }
  })
  observer.observe(document.body, { childList: true, subtree: true })
}

/** 메인 계정이 내 정보를 채우도록 카드를 짚는다. "입력하기"는 그 카드의 입력 창을 열고, 창을 닫으면 다음 카드로 이어진다 */
function startSetupTour(from = 0) {
  const base = baseConfig()
  driver({
    ...base,
    popoverClass: 'menu-tour menu-tour-wide',
    waitForElement: 5000, // 내 정보 화면이 그려질 때까지
    doneBtnText: i18n.t('common.done'),
    steps: SETUP_CARDS.map((key) => ({
      element: `#my-info-${key}`,
      popover: { title: i18n.t(`myInfo.${key}.title`), description: i18n.t(`home.tour.setup.${key}`), side: 'right', align: 'start' },
    })),
    onPopoverRender: (popover, opts) => {
      base.onPopoverRender?.(popover, opts)
      const at = opts.driver.getActiveIndex() ?? 0
      const fill = document.createElement('button')
      fill.type = 'button'
      fill.className = 'driver-popover-footer-btn menu-tour-fill'
      fill.textContent = i18n.t('home.tour.fill')
      fill.onclick = () => {
        opts.driver.destroy()
        // 안내가 다 닫히고 포커스가 돌아온 다음에 연다
        setTimeout(() => {
          onDialogClosed(() => {
            if (at + 1 < SETUP_CARDS.length && location.pathname === '/me') startSetupTour(at + 1)
          })
          document.querySelector<HTMLButtonElement>(`#my-info-${SETUP_CARDS[at]} [data-slot="card-action"] button`)?.click()
        })
      }
      popover.nextButton.before(fill)
    },
  }).drive(from)
}

const MY_INFO_CARDS = ['company', 'contact', 'address', 'manager', 'account'] as const

/** 내 정보 화면만 안내한다: 카드를 하나씩 짚어 무엇을 하는 곳인지 알려 준다 */
export function startMyInfoTour() {
  driver({
    ...baseConfig(),
    doneBtnText: i18n.t('common.done'),
    steps: MY_INFO_CARDS.map((key) => ({
      element: `#my-info-${key}`,
      popover: { title: i18n.t(`myInfo.${key}.title`), description: i18n.t(`myInfo.guide.${key}`), side: 'right', align: 'start' },
    })),
  }).drive()
}

/** 메뉴를 하나씩 짚어 준다. 끝까지 보거나 닫으면 본 것으로 남긴다. 끝까지 보면 onDone을 부른다 */
function startMenuTour(userId: string, isOwner: boolean, onDone?: () => void) {
  const tour = driver({
    ...baseConfig(true), // 건너뛰어도 마지막 내 정보 단계는 보여 준다
    doneBtnText: i18n.t(onDone ? 'home.tour.done' : 'common.done'), // 이어지는 안내가 없으면 "완료"
    // 지금 화면에 없는 메뉴는 건너뛴다 (직원 계정·모바일에는 직원 관리가 없다)
    steps: STEPS.filter(({ to }) => menuLink(to)()).map(({ to, key }) => ({
      element: menuLink(to),
      popover: {
        title: i18n.t(`nav.${key}`),
        description: i18n.t(key === 'myInfo' && !isOwner ? 'home.tour.myInfoStaff' : `home.tour.${key}`),
        side: 'right',
        align: 'start',
      },
    })),
    onDestroyed: (_el, _step, { reason }) => {
      // 'api'는 화면을 떠나 코드로 닫은 경우라 본 것으로 치지 않는다
      if (reason !== 'api') localStorage.setItem(seenKey(userId), '1')
      if (reason === 'done' && onDone) setTimeout(onDone)
    },
  })
  tour.drive()
  return tour
}

/** 안내를 시작하는 함수. 로그인 정보를 아직 못 읽었으면 undefined */
export function useMenuTour() {
  const { data: me } = useMe()
  const navigate = useNavigate()
  const userId = me?.userId
  const isOwner = !!me?.isOwner

  return useMemo(() => {
    if (!userId) return undefined
    // 직원 계정은 내 정보를 고칠 수 없어 메뉴 안내로 끝난다
    const setup = () => {
      navigate('/me')
      startSetupTour()
    }
    return () => startMenuTour(userId, isOwner, isOwner ? setup : undefined)
  }, [userId, isOwner, navigate])
}

/** 처음 홈에 들어온 사람에게 안내를 한 번 띄운다 */
export function useFirstMenuTour() {
  const userId = useMe().data?.userId
  const start = useMenuTour()

  useEffect(() => {
    if (!start || !userId || localStorage.getItem(seenKey(userId))) return
    const tour = start()
    return () => tour.destroy()
  }, [start, userId])
}
