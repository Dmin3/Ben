import { download } from '@/lib/download'
import { Copy } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { InfoRow } from '../my-info/info-parts'
import { AlertsCard } from './alerts-card'
import { BalanceCard } from './balance-card'
import { invoiceUrl, useDepositOverview, type RemittanceAccount } from './data'
import { HistoryCard } from './history-card'

const TT_ROWS = ['holder', 'holderAddress', 'bank', 'address', 'swift', 'account'] as const

function TtGuideDialog({ accounts, open, onOpenChange }: { accounts: RemittanceAccount[]; open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation()
  const rowsOf = (a: RemittanceAccount) => TT_ROWS.filter((key) => a[key])
  // 화면에 보이는 그대로 "항목: 값"을 한 줄씩
  const copyAll = () =>
    navigator.clipboard
      .writeText(accounts.map((a) => rowsOf(a).map((key) => `${t(`deposit.tt.${key}`)}: ${a[key]}`).join('\n')).join('\n\n'))
      .then(() => toast.success(t('deposit.tt.copied')))
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('deposit.tt.title')}</DialogTitle>
          <DialogDescription>{t(accounts.length ? 'deposit.tt.description' : 'deposit.tt.empty')}</DialogDescription>
        </DialogHeader>
        {accounts.map((a) => (
          <dl key={a.id} className="mt-2">
            {rowsOf(a).map((key) => (
              <InfoRow key={key} label={t(`deposit.tt.${key}`)}>
                {a[key]}
              </InfoRow>
            ))}
          </dl>
        ))}
        {accounts.length > 0 && <p className="mt-3 rounded-lg bg-warning-subtle px-3 py-2.5 text-[13px]">{t('deposit.tt.note')}</p>}
        <DialogFooter>
          {accounts.length > 0 && (
            <Button variant="outline" className="h-10 px-4" onClick={copyAll}>
              <Copy /> {t('deposit.tt.copy')}
            </Button>
          )}
          <DialogClose render={<Button className="h-10 px-5" />}>{t('common.close')}</DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function Deposit() {
  const { t } = useTranslation()
  const [ttOpen, setTtOpen] = useState(false)
  const { data, error } = useDepositOverview()

  // BEN이 올린 인보이스가 있으면 가장 최근 것, 없으면 고객이 채워 쓰는 양식(public 폴더)을 받는다
  const downloadInvoice = () => download(data?.invoice ? invoiceUrl(data.invoice.id) : '/SAMPLE CI - HANMAO.xlsx')

  if (!data) {
    if ((error as { status?: number } | null)?.status === 401) return <Navigate to="/login" replace />
    return <p className="py-20 text-center text-sm text-muted-foreground">{t(error ? 'deposit.loadError' : 'deposit.loading')}</p>
  }

  return (
    <div className="space-y-5">
      <h1 className="text-[22px] font-bold">{t('nav.deposit')}</h1>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start">
        <BalanceCard summary={data.summary} onInvoice={downloadInvoice} onTtGuide={() => setTtOpen(true)} />
        <AlertsCard
          onLink={(link) =>
            link === 'invoice'
              ? downloadInvoice()
              : document.getElementById('deposit-history')?.scrollIntoView({ behavior: 'smooth' })
          }
        />
      </div>

      <HistoryCard />

      <TtGuideDialog accounts={data.accounts} open={ttOpen} onOpenChange={setTtOpen} />
    </div>
  )
}
