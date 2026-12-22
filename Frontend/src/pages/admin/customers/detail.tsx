import { zodResolver } from '@hookform/resolvers/zod'
import { useState, type ReactNode } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { FieldError } from '@/components/form/field'
import { ask } from '@/components/ui/ask'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { download } from '@/lib/download'
import { cny, day, signed } from '@/lib/format'
import { cn } from '@/lib/utils'
import { managerSchema, type ManagerForm } from '../schema'
import { panel, td, th } from '../styles'
import { FormPick, PageHead, Panel, Stat } from '../ui'
import { useAdminUser } from '../me'
import { DepositPanel } from './deposit-panel'
import { useCustomer, useCustomerActions, useManagers, type CustomerDetail } from './data'

const NONE = 'none'

/** 고객사 상세 (시안 없음): 회사·계정 정보, 담당자 배정, 이용 정지, 멤버, 최근 예치금·사입 주문, 관리 이력 */
export default function AdminCustomerDetail() {
  const { t } = useTranslation()
  const p = 'adminPages.customers'
  const { data: c, isPending, error } = useCustomer(useParams().id)

  if (!c) {
    // 400은 id 형식이 틀린 경우라 없는 고객사와 같게 본다
    const notFound = [400, 404].includes((error as (Error & { status?: number }) | null)?.status ?? 0)
    return (
      <div className="space-y-4">
        <Link to="/admin/customers" className="text-[13px] text-muted-foreground hover:text-foreground">← {t(`${p}.back`)}</Link>
        <p className={cn(panel, 'py-16 text-center text-sm text-muted-foreground')}>{t(isPending ? `${p}.loading` : notFound ? `${p}.notFound` : `${p}.loadError`)}</p>
      </div>
    )
  }

  const balance = Number(c.balance)
  const dash = (v: string | null | undefined) => v || '-'
  const cert = c.company.certificate
  const certView = cert ? (
    <button type="button" onClick={() => download(`/api/admin/customers/${c.id}/certificate`)} className="text-left break-all underline underline-offset-2 hover:text-primary">{cert.name}</button>
  ) : t(`${p}.certificateNone`)
  const info: [string, ReactNode][] = [
    [t(`${p}.rows.customerNo`), dash(c.customerNo)],
    [t(`${p}.rows.code`), c.code],
    [t(`${p}.rows.ceo`), dash(c.company.ceoName)],
    [t(`${p}.rows.businessType`), dash(c.company.businessType)],
    [t(`${p}.rows.businessNo`), c.company.businessNumberLast4 ? `***-**-*${c.company.businessNumberLast4}` : '-'],
    ...(cert === undefined ? [] : [[t(`${p}.rows.certificate`), certView] as [string, ReactNode]]),
    [t(`${p}.rows.address`), dash(c.company.address)],
    [t(`${p}.rows.owner`), [c.owner.name, c.owner.email, c.owner.phone].filter(Boolean).join(' · ')],
    [t(`${p}.rows.contact`), c.contact ? [c.contact.name, c.contact.title, c.contact.phone, c.contact.email].filter(Boolean).join(' · ') : '-'],
    [t(`${p}.rows.joined`), day(c.joinedAt)],
    [t(`${p}.rows.members`), `${c.memberCount} / ${c.memberLimit}`],
  ]

  return (
    <div className="space-y-4">
      <PageHead
        back={{ to: '/admin/customers', label: t(`${p}.back`) }}
        title={c.name}
        badge={!c.active && <Badge variant="danger">{t(`${p}.tabs.SUSPENDED`)}</Badge>}
        desc={`${c.owner.name} · ${c.owner.email}`}
      />
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label={t(`${p}.cols.balance`)} value={cny(balance)} unit={t('adminPages.yuanUnit')} tone={balance < 0 ? 'danger' : 'default'} />
        <Stat label={t(`${p}.purchaseCount`)} value={c.purchaseSummary.orderCount} unit={t('adminPages.caseUnit')} />
        <Stat label={t(`${p}.purchaseAmount`)} value={cny(Number(c.purchaseSummary.totalAmount))} unit={t('adminPages.yuanUnit')} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Panel title={t(`${p}.info`)}>
            <dl className="divide-y divide-divider text-sm">
              {info.map(([l, v]) => (
                <div key={l} className="flex gap-4 py-2.5">
                  <dt className="w-24 shrink-0 text-muted-foreground">{l}</dt>
                  <dd className="min-w-0 break-words">{v}</dd>
                </div>
              ))}
            </dl>
          </Panel>
          <ManagePanel c={c} />
        </div>
        <div className="space-y-4">
          <Panel title={t(`${p}.members`)}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px]">
                <thead>
                  <tr className="bg-muted/40">
                    {(['name', 'email', 'type', 'status'] as const).map((col) => (
                      <th key={col} className={th}>{t(`${p}.memberCols.${col}`)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {c.members.map((m) => (
                    <tr key={m.id} className="border-b border-divider">
                      <td className={cn(td, 'font-semibold')}>{m.name}</td>
                      <td className={cn(td, 'text-muted-foreground')}>{m.email}</td>
                      <td className={td}>{t(`${p}.memberTypes.${m.type}`)}</td>
                      <td className={td}>
                        <Badge variant={m.status === 'ACTIVE' ? 'success' : 'neutral'}>{t(`${p}.memberStatus.${m.status as 'ACTIVE'}`, { defaultValue: m.status })}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
          {/* 예치금 API는 이용 중인 고객사만 받는다. 정지된 고객사는 최근 내역만 보여 준다 */}
          {c.active ? <DepositPanel accountId={c.id} /> : <Panel title={t(`${p}.deposits`)}>
            <List empty={c.recentTransactions.length === 0}>
              {c.recentTransactions.map((e) => {
                const amount = Number(e.amount)
                return (
                  <li key={e.id} className="flex items-center gap-3 py-2.5 text-sm">
                    <span className="min-w-0 flex-1 truncate">{e.description || e.orderCode || '-'}</span>
                    <b className={cn('tabular-nums', amount > 0 ? 'text-primary' : 'text-destructive')}>{signed(amount)}</b>
                    <span className="text-xs text-muted-foreground tabular-nums">{day(e.occurredOn)}</span>
                  </li>
                )
              })}
            </List>
          </Panel>}
          <Panel title={t(`${p}.purchaseOrders`)}>
            <List empty={c.recentPurchaseOrders.length === 0}>
              {c.recentPurchaseOrders.map((o) => (
                <li key={o.id} className="flex items-center gap-3 py-2.5 text-sm">
                  <span className="min-w-0 flex-1 truncate font-semibold">{o.orderCode}</span>
                  <Badge variant="neutral">{t(`${p}.purchaseStatus.${o.status as 'PLACED'}`, { defaultValue: o.status })}</Badge>
                  <b className="tabular-nums">{cny(Number(o.total))}</b>
                  <span className="text-xs text-muted-foreground tabular-nums">{day(o.createdAt)}</span>
                </li>
              ))}
            </List>
          </Panel>
          <History c={c} />
        </div>
      </div>
    </div>
  )
}

function List({ empty, children }: { empty: boolean; children: React.ReactNode }) {
  const { t } = useTranslation()
  if (empty) return <p className="py-6 text-center text-sm text-muted-foreground">{t('adminPages.customers.none')}</p>
  return <ul className="divide-y divide-divider">{children}</ul>
}

/** 담당자 배정(관리자계정·수퍼관리자), 이용 정지·재개(수퍼관리자). 둘 다 사유가 필요하고 관리 이력에 남는다 */
function ManagePanel({ c }: { c: CustomerDetail }) {
  const { t } = useTranslation()
  const p = 'adminPages.customers'
  const isSuper = useAdminUser().role === 'SUPER'
  const { data: managers = [] } = useManagers()
  const actions = useCustomerActions(c.id)
  const current = c.manager?.userId ?? NONE
  const [busy, setBusy] = useState(false)
  // 처음 배정할 때는 바꾸는 이유랄 게 없어 묻지 않는다. BE는 사유가 필수라 정해진 문구를 보낸다
  const first = !c.manager
  const { register, control, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm<ManagerForm>({
    resolver: zodResolver(managerSchema(first)),
    defaultValues: { managerUserId: current, reason: '' },
  })
  const manager = useWatch({ control, name: 'managerUserId' })

  const saveManager = handleSubmit(async (f) => {
    if (await actions.assignManager(f.managerUserId === NONE ? null : f.managerUserId, first ? t(`${p}.firstManager`) : f.reason)) reset({ ...f, reason: '' })
  })
  const changeStatus = async () => {
    const answer = await ask({
      title: t(c.active ? `${p}.suspendConfirm` : `${p}.resumeConfirm`, { name: c.name }),
      desc: t(c.active ? `${p}.suspendDesc` : `${p}.resumeDesc`),
      ok: t(c.active ? `${p}.suspend` : `${p}.resume`),
      danger: c.active,
      reason: { label: t(`${p}.statusReason`), required: true },
    })
    if (answer === null) return
    setBusy(true)
    await actions.changeStatus(!c.active, answer)
    setBusy(false)
  }
  const options = [
    { value: NONE, label: t(`${p}.noManager`) },
    // 목록에 없는 현재 담당자(비활성 등)도 고를 수 있게 넣어 둔다
    ...(c.manager && !managers.some((m) => m.userId === c.manager?.userId) ? [c.manager] : []),
    ...managers,
  ].map((m) => ('userId' in m ? { value: m.userId, label: m.title ? `${m.name} · ${m.title}` : m.name } : m))

  return (
    <Panel title={t(`${p}.manage`)}>
      <div className="space-y-3 text-sm">
        <label className="block space-y-1.5 font-semibold">
          <span>{t(`${p}.rows.manager`)}</span>
          <FormPick control={control} name="managerUserId" options={options} label={t(`${p}.rows.manager`)} />
        </label>
        {!first && (
          <label className="block space-y-1.5 font-semibold">
            <span>{t(`${p}.reason`)}</span>
            <Textarea rows={2} maxLength={500} {...register('reason')} aria-invalid={!!errors.reason} placeholder={t(`${p}.reasonPlaceholder`)} />
            <FieldError error={errors.reason?.message} />
          </label>
        )}
        <Button
          className="w-full"
          disabled={isSubmitting || manager === current}
          onClick={saveManager}
        >
          {t(`${p}.saveManager`)}
        </Button>
        {isSuper && (
          <Button
            variant="outline"
            className={cn('w-full', c.active && 'border-destructive/40 text-destructive hover:text-destructive')}
            disabled={busy}
            onClick={changeStatus}
          >
            {t(c.active ? `${p}.suspend` : `${p}.resume`)}
          </Button>
        )}
        {!(isSuper && !c.active) && <p className="text-xs text-muted-foreground">{t(isSuper ? `${p}.manageHintSuper` : `${p}.manageHint`)}</p>}
      </div>
    </Panel>
  )
}

/** 관리 이력 (최근 20건) */
function History({ c }: { c: CustomerDetail }) {
  const { t } = useTranslation()
  const p = 'adminPages.customers'
  const { data: managers = [] } = useManagers()
  const name = (id: unknown) => (id ? (managers.find((m) => m.userId === id)?.name ?? '-') : t(`${p}.noManager`))
  const label = (e: CustomerDetail['recentManagementEvents'][number]) =>
    e.action === 'MANAGER_CHANGED'
      ? t(`${p}.events.manager`, { from: name(e.before.managerUserId), to: name(e.after.managerUserId) })
      : e.action === 'STATUS_CHANGED'
        ? t(e.after.active ? `${p}.events.resumed` : `${p}.events.suspended`)
        : e.action

  return (
    <Panel title={t(`${p}.history`)}>
      <List empty={c.recentManagementEvents.length === 0}>
        {c.recentManagementEvents.map((e) => (
          <li key={e.id} className="space-y-0.5 py-2.5 text-sm">
            <div className="flex items-center gap-3">
              <span className="min-w-0 flex-1 font-semibold">{label(e)}</span>
              <span className="text-xs text-muted-foreground tabular-nums">{day(e.createdAt)}</span>
            </div>
            <div className="text-xs text-muted-foreground">
              {name(e.actorUserId)} · {e.reason}
            </div>
          </li>
        ))}
      </List>
    </Panel>
  )
}
