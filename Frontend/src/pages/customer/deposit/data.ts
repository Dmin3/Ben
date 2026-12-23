import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { TFunction } from 'i18next'
import { useTranslation } from 'react-i18next'
import { getJson, must } from '@/lib/api'
import { num, yuan } from '@/lib/format'

// 고객 예치금 API (BE docs/deposit-api.md). 금액은 CNY 십진수 문자열로 와서 화면에서 숫자로 바꾼다

/** 1,234 위안 (고른 언어로) */
export const useCny = () => {
  const { t } = useTranslation()
  return (n: number) => t('units.cny', { amount: num(n) })
}

/** 승인 안내의 잔액 방향(CREDIT 증가, DEBIT 감소)과 양수 금액. 예전 안내와 직접 보낸 안내는 둘 다 null */
export type AlertAmount = { direction: 'CREDIT' | 'DEBIT' | null; amount: string | null }
export type DepositAlert = AlertAmount & { id: string; type: 'correction' | 'topup' | 'confirmed'; message: string; date: string; link: 'history' | 'invoice' | null }
/** 방향을 알면 고른 언어로 문장을 만들고, 모르면 서버 문장을 그대로 쓴다 */
export const alertText = (a: AlertAmount & { message: string }, t: TFunction) =>
  a.direction && a.amount ? t(`deposit.alertText.${a.direction}`, { amount: yuan(Number(a.amount)) }) : a.message
export type DepositSummary = {
  balance: number
  totalCharged: number
  totalUsed: number
  /** 마지막 등록 시각 (ISO). 내역이 없으면 null */
  asOf: string | null
  next: { label: string; date: string; amount: number } | null
}
export type Transaction = {
  id: string
  /** YYYY-MM-DD */
  date: string
  description: string
  /** 서버가 한국어로 적은 고정 문구의 구분. 있으면 고른 언어로 보여 준다 */
  descriptionCode: 'PURCHASE_ORDER' | null
  type: 'in' | 'out'
  orderId: string | null
  /** 입금은 +, 출금은 - */
  amount: number
  /** 이 거래 직후 잔액 */
  balance: number
}
export type TxFilter = { type: 'all' | 'in' | 'out'; period: '3m' | '6m' | '1y' | 'all' }

/** 고객이 TT로 보낼 BEN 수취 계좌. holder는 수취인, address는 은행 주소 */
export type RemittanceAccount = { id: string; holder: string; holderAddress: string | null; bank: string; address: string; swift: string; account: string }

type ApiOverview = {
  summary: { balance: string; totalCharged: string; totalUsed: string; asOf: string | null; next: { label: string; date: string; amount: string } | null }
  invoices: { id: string; fileName: string; createdAt: string }[]
  remittanceAccounts: RemittanceAccount[]
}
type ApiTx = Omit<Transaction, 'amount' | 'balance'> & { amount: string; balance: string }

export const TX_PAGE_SIZE = 10

/** PostgreSQL 시각 문자열(2026-12-05 23:01:02.12+00)을 Date가 읽는 ISO로 */
const iso = (v: string) => v.replace(' ', 'T').replace(/([+-]\d\d)$/, '$1:00')

/** 잔액·다음 차감 예정·인보이스·송금 계좌 */
export const useDepositOverview = () =>
  useQuery({
    queryKey: ['deposit', 'overview'],
    queryFn: async () => {
      const d = await must(getJson<ApiOverview>('/api/deposit'))
      const s = d.summary
      const summary: DepositSummary = {
        balance: Number(s.balance),
        totalCharged: Number(s.totalCharged),
        totalUsed: Number(s.totalUsed),
        asOf: s.asOf && iso(s.asOf),
        next: s.next && { ...s.next, amount: Number(s.next.amount) },
      }
      return { summary, invoice: d.invoices[0] ?? null, accounts: d.remittanceAccounts }
    },
  })

export const useDepositAlerts = (page: number, pageSize: number) =>
  useQuery({
    queryKey: ['deposit', 'alerts', page, pageSize],
    queryFn: () => must(getJson<{ items: DepositAlert[]; total: number }>(`/api/deposit/alerts?page=${page}&pageSize=${pageSize}`)),
    placeholderData: keepPreviousData,
  })

const params = (f: TxFilter) => new URLSearchParams({ type: f.type, period: f.period })

/** 입출금 내역. 기간·종류·페이지는 서버가 거른다 */
export const useTransactions = (f: TxFilter, page: number) =>
  useQuery({
    queryKey: ['deposit', 'transactions', f.type, f.period, page],
    queryFn: async () => {
      const d = await must(getJson<{ items: ApiTx[]; total: number }>(`/api/deposit/transactions?${params(f)}&page=${page}&pageSize=${TX_PAGE_SIZE}`))
      return { total: d.total, items: d.items.map((x) => ({ ...x, amount: Number(x.amount), balance: Number(x.balance) })) }
    },
    placeholderData: keepPreviousData,
  })

/** 같은 필터의 전체 내역 엑셀(.xlsx) (BE가 만든다) */
export const exportUrl = (f: TxFilter) => `/api/deposit/transactions/export?${params(f)}`
export const invoiceUrl = (id: string) => `/api/deposit/invoices/${id}/download`
