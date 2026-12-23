import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { getJson, must, qs } from '@/lib/api'

// 고객 양식 파일 접수 (BE docs/orders-api.md). 고객 홈 "엑셀로 일괄 등록"에서 온다

export type SubmissionStatus = 'PENDING' | 'COMPLETED'
export type Submission = {
  id: string
  accountId: string
  customerName: string
  createdByName: string
  createdAt: string
  memo: string
  status: SubmissionStatus
  handledAt: string | null
  files: { id: string; name: string; contentType: string; sizeBytes: number }[]
}

export const PAGE_SIZE = 10
export const SUBMISSIONS_KEY = ['admin', 'submissions']
export const SUBMISSIONS_URL = '/api/admin/order-submissions'

export const useSubmissions = (status: SubmissionStatus, page: number, pageSize = PAGE_SIZE) =>
  useQuery({
    queryKey: [...SUBMISSIONS_KEY, status, page, pageSize],
    queryFn: () => must(getJson<{ items: Submission[]; total: number }>(`${SUBMISSIONS_URL}?${qs({ status, page, pageSize })}`)),
    placeholderData: keepPreviousData,
  })
/** 처리 상태별 접수 수 */
export const useSubmissionCount = (status: SubmissionStatus) => useSubmissions(status, 1, 1).data?.total
