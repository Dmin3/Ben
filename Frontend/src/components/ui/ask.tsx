import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'
import { create } from 'zustand'
import { FieldError } from '@/components/form/field'
import { askSchema, type AskForm } from '@/lib/validators'
import { Button } from './button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './dialog'
import { Textarea } from './textarea'

type Question = {
  title: string
  desc?: string
  /** 확인 버튼 글자 */
  ok: string
  /** 되돌리기 어려운 동작이면 확인 버튼을 빨갛게 */
  danger?: boolean
  /** 사유 칸. 없으면 확인만 받는다 */
  reason?: { label: string; required?: boolean; initial?: string }
}

const useAsk = create<{ open: boolean; q?: Question; resolve?: (v: string | null) => void }>(() => ({ open: false }))

const answer = (v: string | null) => {
  useAsk.getState().resolve?.(v)
  useAsk.setState({ open: false, resolve: undefined }) // q는 닫히는 동안 보이도록 남긴다
}

/** 브라우저 confirm/prompt 대신 쓰는 확인 창. 취소하면 null, 확인하면 적은 사유(사유 칸이 없으면 빈 문자열) */
export const ask = (q: Question) => {
  answer(null)
  return new Promise<string | null>((resolve) => useAsk.setState({ open: true, q, resolve }))
}

function AskBody({ q }: { q: Question }) {
  const { t } = useTranslation()
  const { register, handleSubmit, formState: { errors } } = useForm<AskForm>({
    resolver: zodResolver(askSchema(q.reason?.required)),
    defaultValues: { reason: q.reason?.initial ?? '' },
  })
  return (
    <form className="flex flex-1 flex-col gap-4" noValidate onSubmit={handleSubmit((v) => answer(v.reason))}>
      <DialogHeader>
        <DialogTitle className="pr-8 leading-snug break-keep">{q.title}</DialogTitle>
        {q.desc && <DialogDescription className="leading-relaxed break-keep whitespace-pre-line">{q.desc}</DialogDescription>}
      </DialogHeader>
      {q.reason && (
        <div>
          <label className="block text-[13px] font-semibold">
            {q.reason.label}
            <Textarea rows={3} maxLength={500} className="mt-2.5 font-normal" {...register('reason')} aria-invalid={!!errors.reason} />
          </label>
          <FieldError error={errors.reason?.message} className="mt-1.5" />
        </div>
      )}
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" className="h-10 px-4" />}>{t('common.cancel')}</DialogClose>
        <Button type="submit" variant={q.danger ? 'destructive' : 'default'} className="h-10 px-5 font-semibold">{q.ok}</Button>
      </DialogFooter>
    </form>
  )
}

/** ask()가 띄우는 창. 레이아웃에 한 번만 둔다 */
export function AskDialog() {
  const { open, q } = useAsk()
  const { pathname } = useLocation()
  // 뒤로 가기 등으로 화면을 떠나면 취소로 친다
  useEffect(() => () => answer(null), [pathname])

  return (
    <Dialog open={open} onOpenChange={(v) => !v && answer(null)}>
      <DialogContent className="sm:max-w-md">{q && <AskBody key={q.title} q={q} />}</DialogContent>
    </Dialog>
  )
}
