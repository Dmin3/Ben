import { zodResolver } from '@hookform/resolvers/zod'
import { Pencil } from 'lucide-react'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { toast } from 'sonner'
import { FormDate } from '@/components/form/date-input'
import { FieldError } from '@/components/form/field'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { day, kstDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useCustomerList, useManagers } from '../customers/data'
import { FileBox } from '../file-box'
import { issueSchema, noteSchema, type IssueForm as IssueValues } from '../schema'
import { panel } from '../styles'
import { FormPick, Panel, Pick } from '../ui'
import { fileUrl, useAdminFactory, useAdminFactoryFiles, useAdminFactoryIssues, useFactoryActions, type FactoryFile } from './data'

const p = 'adminPages.factories'

function Rows({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="divide-y divide-divider text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex gap-4 py-2.5">
          <dt className="w-24 shrink-0 text-muted-foreground">{label}</dt>
          <dd className="min-w-0 break-words">{value || '-'}</dd>
        </div>
      ))}
    </dl>
  )
}

/** 이슈 등록 폼: 거래 중인 고객사에만 등록할 수 있다 */
function IssueForm({ id, accounts, onDone }: { id: string; accounts: { accountId: string; name: string }[]; onDone: () => void }) {
  const { t } = useTranslation()
  const { addIssue } = useFactoryActions(id)
  const { register, control, handleSubmit, formState: { errors, isSubmitting } } = useForm<IssueValues>({
    resolver: zodResolver(issueSchema),
    defaultValues: { accountId: accounts[0]?.accountId ?? '', type: 'DELAY', title: '', orderCode: '', date: kstDate() },
  })
  if (!accounts.length) return <p className="mb-3 rounded-lg bg-muted/60 p-3 text-xs text-muted-foreground">{t(`${p}.issueNeedsCustomer`)}</p>

  const submit = handleSubmit(async ({ date, ...f }) => {
    // 날짜만 고르므로 한국시간 0시로 보낸다
    if (await addIssue({ ...f, orderCode: f.orderCode || null, occurredAt: `${date}T00:00:00+09:00` })) onDone()
  })
  return (
    <form noValidate onSubmit={submit} className="mb-3 grid gap-2 rounded-xl bg-muted/50 p-3 sm:grid-cols-2">
      <div className="space-y-1.5">
        <FormPick control={control} name="accountId" label={t(`${p}.issueCustomer`)} options={accounts.map((a) => ({ value: a.accountId, label: a.name }))} />
        <FieldError error={errors.accountId?.message} />
      </div>
      <FormPick control={control} name="type" label={t(`${p}.issueType`)} options={(['DELAY', 'DEFECT', 'ETC'] as const).map((v) => ({ value: v, label: t(`${p}.issueTypes.${v}`) }))} />
      <div className="space-y-1.5 sm:col-span-2">
        <Input className="h-10" maxLength={300} {...register('title')} aria-invalid={!!errors.title} placeholder={t(`${p}.issueTitle`)} aria-label={t(`${p}.issueTitle`)} />
        <FieldError error={errors.title?.message} />
      </div>
      <Input className="h-10" maxLength={100} {...register('orderCode')} placeholder={t(`${p}.issueOrder`)} aria-label={t(`${p}.issueOrder`)} />
      <div className="space-y-1.5">
        <FormDate control={control} name="date" label={t(`${p}.issueDate`)} />
        <FieldError error={errors.date?.message} />
      </div>
      <Button type="submit" className="h-10 sm:col-span-2" disabled={isSubmitting}>{t('adminPages.register')}</Button>
    </form>
  )
}

/** 내부 메모 추가 */
function NoteForm({ add }: { add: (content: string) => Promise<unknown> }) {
  const { t } = useTranslation()
  const { register, handleSubmit, reset, formState: { errors, isSubmitting } } = useForm({ resolver: zodResolver(noteSchema), defaultValues: { content: '' } })
  const submit = handleSubmit(async (f) => {
    if (await add(f.content)) reset()
  })
  return (
    <form noValidate onSubmit={submit} className="mt-3">
      <div className="flex gap-2">
        <Input maxLength={5000} {...register('content')} aria-invalid={!!errors.content} placeholder={t(`${p}.memoPlaceholder`)} aria-label={t(`${p}.memo`)} className="h-10" />
        <Button type="submit" disabled={isSubmitting} className="h-10 bg-foreground text-background hover:bg-foreground/90">{t('adminPages.register')}</Button>
      </div>
      <FieldError error={errors.content?.message} className="mt-1.5" />
    </form>
  )
}

/** 공장 상세 (관리자): 이슈, 거래 고객사, 공장 정보·연락처(내부), 담당자, 파일, 내부 메모 */
export default function AdminFactoryDetail() {
  const { t } = useTranslation()
  const { id } = useParams()
  const { data, isPending } = useAdminFactory(id)
  const factoryId = data?.factory.id
  const { data: issues = [] } = useAdminFactoryIssues(factoryId)
  const { data: files = [] } = useAdminFactoryFiles(factoryId)
  const { data: managers = [] } = useManagers()
  const customers = useCustomerList()
  const actions = useFactoryActions(factoryId)
  const [issueOpen, setIssueOpen] = useState(false)
  const [connectId, setConnectId] = useState<string | null>(null)
  const [visibility, setVisibility] = useState<FactoryFile['visibility']>('INTERNAL')
  const [busy, setBusy] = useState(false)

  if (!data) {
    return (
      <div className="space-y-4">
        <Link to="/admin/factories" className="text-[13px] text-muted-foreground hover:text-foreground">← {t(`${p}.back`)}</Link>
        <p className={cn(panel, 'py-16 text-center text-sm text-muted-foreground')}>{t(isPending && id ? 'adminPages.deposit.loading' : 'factories.notFound')}</p>
      </div>
    )
  }

  const { factory: f, internal, tags, accounts, notes } = data
  const active = accounts.filter((a) => a.status === 'ACTIVE')
  const open = issues.filter((i) => !i.resolved)
  const nameOf = (userId: string | null | undefined) => managers.find((m) => m.userId === userId)?.name ?? '-'
  const customerName = (accountId: string) => accounts.find((a) => a.accountId === accountId)?.name ?? '-'
  const run = async (fn: () => Promise<unknown>, okMsg?: string) => {
    setBusy(true)
    const ok = await fn()
    setBusy(false)
    if (ok && okMsg) toast.success(okMsg)
    return ok
  }

  return (
    <div className="space-y-4">
      <Link to="/admin/factories" className="text-[13px] text-muted-foreground hover:text-foreground">← {t(`${p}.back`)}</Link>

      <section className={cn(panel, 'flex flex-wrap items-center gap-4 p-6')}>
        <span className="flex size-16 items-center justify-center rounded-2xl bg-primary-soft text-2xl font-bold text-accent-foreground">{f.name[0]}</span>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-extrabold">{f.name}</h1>
            <Badge variant={f.status === 'ACTIVE' ? 'success' : 'neutral'}>{t(`${p}.statusTabs.${f.status}`)}</Badge>
            <Badge variant="info">{t(`${p}.grades.${f.grade}`)}</Badge>
          </div>
          <p className="text-[13px] text-muted-foreground">{[f.legalName, f.region, f.primaryCategory, f.code, day(f.createdAt)].filter(Boolean).join(' · ')}</p>
          {tags.length > 0 && <p className="text-xs text-muted-foreground">{tags.join(', ')}</p>}
        </div>
        <Button variant="outline" nativeButton={false} render={<Link to={`/admin/factories/${f.id}/edit`} />}><Pencil /> {t(`${p}.editInfo`)}</Button>
      </section>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Panel
            title={<>{t(`${p}.issueHistory`)} {open.length > 0 && <Badge variant="danger">{t(`${p}.openIssues`, { count: open.length })}</Badge>}</>}
            action={<button type="button" onClick={() => setIssueOpen((v) => !v)} className="text-[13px] font-semibold text-primary hover:underline">{t('adminPages.orderDetail.addIssue')}</button>}
          >
            {issueOpen && <IssueForm id={f.id} accounts={active} onDone={() => setIssueOpen(false)} />}
            {issues.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">{t('adminPages.none')}</p>
            ) : (
              <ul className="divide-y divide-divider">
                {issues.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-start gap-3 py-3.5">
                    <Badge variant={i.resolved ? 'neutral' : 'danger'} className="mt-0.5">{t(`${p}.issueStates.${i.resolved ? 'resolved' : 'open'}`)}</Badge>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold">
                        <span className="mr-1.5 text-xs font-normal text-muted-foreground">{t(`${p}.issueTypes.${i.type}`)}</span>
                        {i.title}
                      </div>
                      <div className="text-xs text-muted-foreground">{[customerName(i.accountId), i.orderCode].filter(Boolean).join(' · ')}</div>
                    </div>
                    <span className="text-xs text-muted-foreground tabular-nums">{day(i.occurredAt)}</span>
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" disabled={busy} onClick={() => run(() => actions.resolveIssue(i.id, !i.resolved))}>
                      {t(`${p}.${i.resolved ? 'reopen' : 'resolve'}`)}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>

          <Panel title={t(`${p}.customers`)} action={<Badge variant="info">{t('adminPages.count', { count: active.length })}</Badge>}>
            <p className="-mt-2 mb-3 text-xs text-muted-foreground">{t(`${p}.customersHint`)}</p>
            <ul className="divide-y divide-divider">
              {accounts.map((a) => (
                <li key={a.accountId} className={cn('flex items-center gap-3 py-2.5 text-sm', a.status !== 'ACTIVE' && 'opacity-60')}>
                  <Link to={`/admin/customers/${a.accountId}`} className="min-w-0 flex-1 truncate font-semibold hover:underline">{a.name}</Link>
                  <Badge variant={a.status === 'ACTIVE' ? 'success' : 'neutral'}>{t(`${p}.linkStates.${a.status}`)}</Badge>
                  <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" disabled={busy} onClick={() => run(() => actions.connect(a.accountId, a.status === 'ACTIVE' ? 'ARCHIVED' : 'ACTIVE'))}>
                    {t(`${p}.${a.status === 'ACTIVE' ? 'disconnect' : 'reconnect'}`)}
                  </Button>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex gap-2">
              <Pick
                className="flex-1"
                label={t(`${p}.connectPick`)}
                value={connectId}
                onChange={setConnectId}
                placeholder={t(`${p}.connectPick`)}
                options={customers.filter((c) => !active.some((a) => a.accountId === c.id)).map((c) => ({ value: c.id, label: c.name }))}
              />
              <Button
                className="h-10"
                disabled={!connectId || busy}
                onClick={async () => {
                  if (connectId && (await run(() => actions.connect(connectId, 'ACTIVE'), t(`${p}.connected`)))) setConnectId(null)
                }}
              >
                {t(`${p}.connect`)}
              </Button>
            </div>
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel title={t(`${p}.info`)}>
            <Rows
              rows={[
                [t(`${p}.infoRows.address`), [f.region, f.address].filter(Boolean).join(' · ')],
                [t(`${p}.infoRows.items`), internal?.items ?? ''],
                [t(`${p}.infoRows.capacity`), internal?.capacity ?? ''],
                [t(`${p}.infoRows.moq`), internal?.moq ?? ''],
                [t(`${p}.infoRows.lead`), internal?.lead ?? ''],
                [t(`${p}.infoRows.sample`), internal?.sample ?? ''],
                [t(`${p}.infoRows.payment`), internal?.payment ?? ''],
              ]}
            />
          </Panel>
          <Panel title={<>{t(`${p}.contact`)} <Badge variant="neutral">{t('adminPages.internal')}</Badge></>}>
            <Rows
              rows={[
                [t(`${p}.contactRows.name`), [internal?.contactName, internal?.contactTitle].filter(Boolean).join(' · ')],
                [t(`${p}.contactRows.wechat`), internal?.wechat ?? ''],
                [t(`${p}.contactRows.phone`), internal?.phone ?? ''],
                [t(`${p}.contactRows.email`), internal?.email ?? ''],
              ]}
            />
            <p className="mt-2 text-xs text-muted-foreground">{t(`${p}.contactHint`)}</p>
          </Panel>
          <Panel title={t(`${p}.benManager`)}>
            <p className="text-sm font-semibold">{nameOf(internal?.managerUserId)}</p>
            <p className="mt-1 text-xs text-muted-foreground">{t(`${p}.managerHint`)}</p>
          </Panel>
          <Panel title={t(`${p}.files`)}>
            <FileBox
              files={files.map((file) => ({ ...file, tag: <Badge variant={file.visibility === 'CUSTOMERS' ? 'info' : 'neutral'}>{t(`${p}.visibilities.${file.visibility}`)}</Badge> }))}
              urlOf={(fileId) => fileUrl(f.id, fileId)}
              upload={(file) => actions.upload(file, visibility)}
              remove={actions.removeFile}
              hint={t(`${p}.fileHint`)}
            >
              <Pick
                className="flex-1"
                label={t(`${p}.visibility`)}
                value={visibility}
                onChange={(v) => setVisibility(v as FactoryFile['visibility'])}
                options={(['INTERNAL', 'CUSTOMERS'] as const).map((v) => ({ value: v, label: t(`${p}.visibilities.${v}`) }))}
              />
            </FileBox>
          </Panel>
          <Panel title={t(`${p}.memo`)}>
            <ul className="space-y-2">
              {notes.map((m) => (
                <li key={m.id} className="rounded-xl bg-muted/60 p-3">
                  <div className="flex justify-between text-xs"><b>{nameOf(m.actorUserId)}</b><span className="text-muted-foreground tabular-nums">{day(m.createdAt)}</span></div>
                  <p className="mt-1 text-sm break-words whitespace-pre-line">{m.content}</p>
                </li>
              ))}
            </ul>
            <NoteForm add={(content) => actions.addNote(f.id, content)} />
          </Panel>
        </div>
      </div>
    </div>
  )
}
