import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink } from 'react-router'
import { DateInput } from '@/components/form/date-input'
import { Pager } from '@/components/pager'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import { useManagers } from '../customers/data'
import { useAdminUser } from '../me'
import { AdminMyInfo } from '../my-info'
import { panel, td, th } from '../styles'
import { PageHead, Panel, Pick } from '../ui'
import { PAGE_SIZE, useActivities, useStaff, type ActivityArea } from './data'
import { Notices } from './notices'
import { Roles } from './staff'

type Section = 'me' | 'notices' | 'roles' | 'activity'
const p = 'adminPages.settings'
const AREAS: ActivityArea[] = ['ORDER', 'OEM', 'CUSTOMER', 'DEPOSIT', 'FACTORY', 'NOTICE', 'STAFF', 'FINANCE', 'AUTH']
const ALL = 'all'

function Activity() {
  const { t } = useTranslation()
  const [who, setWho] = useState(ALL)
  const [area, setArea] = useState(ALL)
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const { data: managers = [] } = useManagers()
  // 담당자 목록은 활성 운영자만이라, 최고관리자는 정지된 운영자 이름도 운영자 목록에서 찾는다
  const { data: staff = [] } = useStaff(useAdminUser().role === 'SUPER')
  const { data, isPending, isError } = useActivities({
    actorUserId: who === ALL ? undefined : who,
    area: area === ALL ? undefined : area,
    from: from ? `${from}T00:00:00+09:00` : undefined,
    to: to ? `${to}T23:59:59+09:00` : undefined,
    page,
  })
  const rows = data?.items ?? []
  const name = (id: string | null) => (id ? (managers.find((m) => m.userId === id)?.name ?? staff.find((s) => s.id === id)?.name ?? t(`${p}.activity.unknown`)) : t(`${p}.activity.system`))
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v)
    setPage(1)
  }
  return (
    <Panel
      title={t(`${p}.activity.title`)}
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Pick className="w-32" label={t(`${p}.activity.allStaff`)} value={who} onChange={reset(setWho)} options={[{ value: ALL, label: t(`${p}.activity.allStaff`) }, ...managers.map((m) => ({ value: m.userId, label: m.name }))]} />
          <Pick className="w-32" label={t(`${p}.activity.allMenus`)} value={area} onChange={reset(setArea)} options={[{ value: ALL, label: t(`${p}.activity.allMenus`) }, ...AREAS.map((a) => ({ value: a, label: t(`${p}.activity.areas.${a}`) }))]} />
          <DateInput className="w-36" label={t(`${p}.activity.from`)} value={from} max={to} onChange={reset(setFrom)} clearable />
          ~
          <DateInput className="w-36" label={t(`${p}.activity.to`)} value={to} min={from} onChange={reset(setTo)} clearable />
        </div>
      }
    >
      <p className="-mt-3 mb-4 text-xs text-muted-foreground">{t(`${p}.activity.desc`)}</p>
      <div className="overflow-x-auto">
        <table className="w-full sm:min-w-[640px]">
          <thead>
            <tr className="bg-muted/40">
              {(['at', 'who', 'menu', 'text'] as const).map((c) => (
                <th key={c} className={cn(th, c === 'menu' && 'hidden sm:table-cell')}>{t(`${p}.activity.cols.${c}`)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={4} className="py-10 text-center text-sm text-muted-foreground">
                  {t(isPending ? 'adminPages.deposit.loading' : isError ? 'adminPages.deposit.loadError' : `${p}.activity.empty`)}
                </td>
              </tr>
            )}
            {rows.map((a) => (
              <tr key={a.id} className="border-b border-divider">
                <td className={cn(td, 'w-24 text-muted-foreground tabular-nums whitespace-normal sm:w-auto sm:whitespace-nowrap')}>{new Date(a.createdAt).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' })}</td>
                <td className={cn(td, 'font-bold')}>{name(a.actorUserId)}</td>
                <td className={cn(td, 'hidden sm:table-cell')}><Badge variant="neutral">{t(`${p}.activity.areas.${a.area}`)}</Badge></td>
                <td className={cn(td, 'whitespace-normal')}>
                  <Badge variant="neutral" className="mr-1.5 sm:hidden">{t(`${p}.activity.areas.${a.area}`)}</Badge>
                  {t(`${p}.activity.actions.${a.action}`, { defaultValue: a.action })}
                  {a.reason && <span className="ml-1.5 text-xs text-muted-foreground">({a.reason})</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pager page={page} total={data?.total ?? 0} pageSize={PAGE_SIZE} onChange={setPage} className="mt-3" />
    </Panel>
  )
}

/** 설정: 왼쪽 하위 메뉴 + 내 정보·공지사항·관리자 권한·활동 기록 */
export default function AdminSettings({ section }: { section: Section }) {
  const { t } = useTranslation()
  const links: { key: Section; to: string }[] = [
    { key: 'me', to: '/admin/settings/me' },
    { key: 'notices', to: '/admin/settings/notices' },
    { key: 'roles', to: '/admin/settings/roles' },
    { key: 'activity', to: '/admin/settings/activity' },
  ]
  return (
    <div>
      <PageHead title={t(`${p}.title`)} desc={t(`${p}.desc`)} />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[200px_minmax(0,1fr)]">
        <nav className={cn(panel, 'flex gap-1 overflow-x-auto p-2 lg:flex-col')}>
          {links.map((l) => (
            <NavLink
              key={l.key}
              to={l.to}
              className={({ isActive }) => cn('shrink-0 rounded-lg px-3 py-2.5 text-sm', isActive ? 'bg-primary-soft font-semibold text-accent-foreground' : 'hover:bg-muted')}
            >
              {t(`${p}.menu.${l.key}`)}
            </NavLink>
          ))}
        </nav>
        {section === 'me' && <AdminMyInfo />}
        {section === 'notices' && <Notices />}
        {section === 'roles' && <Roles />}
        {section === 'activity' && <Activity />}
      </div>
    </div>
  )
}
