import { useState } from 'react'
import { PhoneVerify, type PhonePurpose, type VerifiedPhone } from './phone-verify'

/** 가입 폼의 휴대폰 인증 단계. needed가 false면(이미 번호가 있으면) 아무것도 그리지 않고 통과한다 */
export function usePhoneStep(purpose: PhonePurpose, needed = true) {
  const [phone, setPhone] = useState<VerifiedPhone | null>(null)
  const [error, setError] = useState<string>()
  const ok = !needed || !!phone
  const view = needed && (
    <PhoneVerify
      purpose={purpose}
      error={error}
      onChange={(v) => {
        setPhone(v)
        setError(undefined)
      }}
    />
  )
  const check = () => {
    if (!ok) setError('validation.phoneVerify')
    return ok
  }
  const body = phone ? { phone: phone.phone, phoneVerificationToken: phone.token } : {}
  return { view, check, body }
}
