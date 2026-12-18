import { ArrowDown, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { KIND_STEPS } from '@/components/order/steps'
import type { Task } from '@/mocks/tasks'

type Action = {
  key:
    | 'viewRequest'
    | 'editRequest'
    | 'quote'
    | 'schedule'
    | 'sampleImages'
    | 'qcImages'
    | 'orderDetail'
    | 'inboundDetail'
    | 'inspectionImages'
    | 'customsInvoice'
    | 'closingDocs'
  ready: boolean
  download?: boolean
}

/** 버튼마다 오더 상세의 어느 탭으로 갈지 */
const TAB_OF: Record<Action['key'], string> = {
  viewRequest: 'tab=request',
  editRequest: 'tab=request&edit=1',
  quote: 'tab=docs',
  schedule: 'tab=docs',
  sampleImages: 'tab=images',
  qcImages: 'tab=images',
  orderDetail: 'tab=request',
  inboundDetail: 'tab=request',
  inspectionImages: 'tab=images',
  customsInvoice: 'tab=docs',
  closingDocs: 'tab=docs',
}

// ponytail: 버튼 활성 조건을 진행 단계로 추정함 (해당 단계에 닿으면 열림).
// 실제로는 서류가 올라왔는지를 서버가 알려줘야 한다
function actionsFor(task: Task): Action[] {
  if (task.stage === 'reviewing') {
    return [
      { key: 'viewRequest', ready: true },
      { key: 'editRequest', ready: true },
      { key: 'quote', ready: false },
      { key: 'schedule', ready: false },
    ]
  }
  const steps: readonly string[] = KIND_STEPS[task.kind]
  const step = task.stage === 'completed' ? 99 : task.step
  const reached = (s: string) => step >= steps.indexOf(s)
  // 통관 단계에 들어서면 인보이스, 배송 단계면 마감서류
  const docs: Action[] = [
    { key: 'customsInvoice', ready: reached('customs') },
    { key: 'closingDocs', ready: reached('delivery'), download: true },
  ]
  if (task.kind === 'purchase') return [{ key: 'orderDetail', ready: true }, { key: 'inspectionImages', ready: reached('inspection') }, ...docs]
  if (task.kind === 'logistics') return [{ key: 'inboundDetail', ready: true }, ...docs]
  return [{ key: 'sampleImages', ready: step >= 1 }, { key: 'qcImages', ready: reached('inspection') }, ...docs]
}

/** 업무 카드 오른쪽 서류/동작 버튼 목록. 아직 준비 안 된 항목은 "준비 전"으로 비활성 */
export function TaskActions({ task }: { task: Task }) {
  const { t } = useTranslation()

  return (
    <ul className="space-y-2">
      {actionsFor(task).map((a) => {
        const label = t(`tasks.actions.${a.key}`)
        return (
          <li key={a.key}>
            {a.ready ? (
              <Link
                to={`/orders/${task.id}?${TAB_OF[a.key]}`}
                className="flex h-11 w-full items-center justify-between rounded-lg border border-primary/50 bg-card dark:border-primary/80 px-3.5 text-[13px] font-semibold text-primary transition-colors hover:bg-accent"
              >
                {label}
                {a.download ? <ArrowDown className="size-4" /> : <ChevronRight className="size-4" />}
              </Link>
            ) : (
              <div
                aria-disabled
                className="flex h-11 w-full items-center justify-between rounded-lg border border-dashed px-3.5 text-[13px] text-subtle-foreground"
              >
                {label}
                <span className="text-[11px]">{t('tasks.notReady')}</span>
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
