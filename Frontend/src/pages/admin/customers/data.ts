import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getAll, getJson, must, patchJson, putJson, qs, type ApiResult } from '@/lib/api'
import { useApiDone } from '@/lib/hooks'

// 관리자 고객사 관리 API (BE docs/admin-customers-api.md). 금액은 소수 정밀도를 지킨 문자열로 온다

type Page<T> = { items: T[]; total: number; page: number; pageSize: number }
export type CustomerStatus = 'ACTIVE' | 'SUSPENDED'
export type Manager = { userId: string; name: string; email: string; title: string | null }

export type CustomerRow = {
  id: string
  code: string
  name: string
  customerNo: string | null
  active: boolean
  status: CustomerStatus
  joinedAt: string
  memberLimit: number
  owner: { userId: string; name: string; email: string; phone: string | null }
  manager: Manager | null
  balance: string
  memberCount: number
}

export type CustomerDetail = CustomerRow & {
  // businessNo: 전체 번호. 원본이 없는 예전 회사는 가려진 번호.
  company: { nameEn: string | null; ceoName: string | null; businessType: string | null; address: string | null; businessNo: string | null; certificate: { name: string; contentType: string; uploadedAt: string } | null }
  contact: { name: string; title: string; phone: string; email: string } | null
  addresses: { id: string; name: string; address: string; recipient: string; phone: string; isDefault: boolean }[]
  members: { id: string; userId: string; name: string; email: string; type: 'MAIN' | 'SUB'; role: string; status: string; authMethod: string }[]
  recentTransactions: { id: string; amount: string; description: string | null; occurredOn: string; orderCode: string | null }[]
  recentPurchaseOrders: { id: string; orderCode: string; total: string; status: string; createdAt: string }[]
  purchaseSummary: { orderCount: number; totalAmount: string }
  recentManagementEvents: {
    id: string
    actorUserId: string
    action: 'MANAGER_CHANGED' | 'STATUS_CHANGED' | string
    reason: string
    before: Record<string, unknown>
    after: Record<string, unknown>
    createdAt: string
  }[]
}

export const PAGE_SIZE = 20
const KEY = ['admin', 'customers']

/** SHORTAGE: 예치금 잔액이 0보다 작은 고객사 */
export const useCustomers = (q: string, status: 'ALL' | CustomerStatus | 'SHORTAGE', page: number, pageSize = PAGE_SIZE) =>
  useQuery({
    queryKey: [...KEY, 'list', q, status, page, pageSize],
    queryFn: () => must(getJson<Page<CustomerRow>>(`/api/admin/customers?${qs({ q, page, pageSize, ...(status === 'SHORTAGE' ? { negativeBalance: 'true' } : { status }) })}`)),
    placeholderData: keepPreviousData,
  })

export const useCustomer = (id: string | undefined) =>
  useQuery({
    queryKey: [...KEY, 'detail', id],
    queryFn: () => must(getJson<CustomerDetail>(`/api/admin/customers/${id}`)),
    enabled: !!id,
    retry: (count, error) => ![400, 404].includes((error as Error & { status?: number }).status ?? 0) && count < 2,
  })

/** 고객사 전부 (선택지·이름표). ponytail: 고르기 불편할 만큼 많아지면 검색형 선택으로 바꾼다 */
export const useCustomerList = () =>
  useQuery({
    queryKey: [...KEY, 'names'],
    queryFn: () => getAll<CustomerRow>('/api/admin/customers?pageSize=100'),
  }).data ?? []

export const useCustomerNames = () => {
  const names = new Map(useCustomerList().map((c) => [c.id, c.name]))
  return (accountId: string) => names.get(accountId) ?? '-'
}

/** 담당자 후보 전부 */
export const useManagers = () =>
  useQuery({
    queryKey: [...KEY, 'managers'],
    queryFn: () => getAll<Manager>('/api/admin/customers/managers?pageSize=100'),
  })

/** 담당자 배정·이용 정지. 성공하면 목록과 상세를 다시 읽는다. 실패하면 문구를 띄우고 false */
export function useCustomerActions(id: string) {
  const done = useApiDone('adminPages.customers.errors', KEY)
  const run = async (call: Promise<ApiResult<unknown>>) => !!(await done(await call))
  return {
    assignManager: (managerUserId: string | null, reason: string) => run(putJson(`/api/admin/customers/${id}/manager`, { managerUserId, reason })),
    changeStatus: (active: boolean, reason: string) => run(patchJson(`/api/admin/customers/${id}/status`, { active, reason })),
  }
}
