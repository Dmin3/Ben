import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { postJson } from '@/lib/api'
import { AuthShell, ErrorAlert } from '../auth-shell'
import { usePhoneStep } from '../phone-step'
import { BackToSignup, InvitationCodeInput, PendingNotice, PersonFields, SectionTitle } from './form-parts'
import { subSignupSchema, type SubSignupValues } from './schema'

/** 직원(서브 계정) 자체 가입: 회사 코드로 합류 요청 → 회사 대표가 승인하면 로그인 가능 */
export default function SubSignup() {
  const { t } = useTranslation()
  const phone = usePhoneStep('SUB_SIGNUP')
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const form = useForm<SubSignupValues>({
    resolver: zodResolver(subSignupSchema),
    defaultValues: { invitationCode: '', name: '', email: '', password: '', confirm: '' },
  })

  const onSubmit = async (v: SubSignupValues) => {
    setError(null)
    if (!phone.check()) return
    const res = await postJson('/api/auth/sub/register', {
      invitationCode: v.invitationCode,
      name: v.name,
      email: v.email,
      password: v.password,
      ...phone.body,
    })
    if (res.ok) setDone(true)
    else setError(res.code)
  }

  if (done) {
    return (
      <AuthShell title={t('signup.subTitle')} compact>
        <PendingNotice />
      </AuthShell>
    )
  }

  return (
    <AuthShell title={t('signup.subTitle')} compact>
      <BackToSignup />
      <FormProvider {...form}>
        <form
          noValidate
          onSubmit={form.handleSubmit(onSubmit, phone.check)}
          className="space-y-8"
        >
          <section className="space-y-4">
            <SectionTitle>{t('signup.joinSection')}</SectionTitle>
            <InvitationCodeInput />
          </section>
          <section className="space-y-4">
            <SectionTitle>{t('signup.personSection')}</SectionTitle>
            {phone.view}
            <PersonFields />
          </section>

          <div className="space-y-3">
            <ErrorAlert code={error} />
            <Button type="submit" className="h-12 w-full rounded-lg text-[15px] font-bold" disabled={form.formState.isSubmitting}>
              {t('signup.submitSub')}
            </Button>
          </div>
        </form>
      </FormProvider>
    </AuthShell>
  )
}
