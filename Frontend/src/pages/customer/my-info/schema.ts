import { z } from 'zod'
import { formatPhone } from '@/lib/format'
import { newPassword } from '@/lib/validators'

// 에러 메시지는 번역 키. Field 컴포넌트가 화면 언어로 바꿔 보여준다
const required = z.string().trim().min(1, 'validation.required')
// 예전에 하이픈 없이 저장된 번호도 그대로 저장할 수 있게 맞춘 뒤 검사한다
const phone = z
  .string()
  .overwrite(formatPhone)
  .regex(/^0\d{1,2}-\d{3,4}-\d{4}$/, 'validation.phone')

// 비워 두면 null로 보낸다
const optional = z.string().trim().max(500)
export const companySchema = z.object({
  name: required,
  nameEn: optional,
  ceo: optional,
  businessType: optional,
  address: optional,
  // 전체 번호가 저장돼 있지 않은 예전 회사만 입력한다. 비우면 보내지 않는다
  businessNo: z.string().trim().regex(/^(\d{3}-?\d{2}-?\d{5})?$/, 'validation.businessNo'),
})
export type CompanyForm = z.infer<typeof companySchema>

export const contactSchema = z.object({
  name: required,
  title: required,
  phone,
  email: z.email('validation.email'),
})
export type ContactForm = z.infer<typeof contactSchema>

export const addressSchema = z.object({
  name: required,
  address: required,
  recipient: required,
  phone,
})
export type AddressForm = z.infer<typeof addressSchema>

export const passwordSchema = z
  .object({
    current: z.string().min(1, 'validation.currentPassword'),
    next: newPassword,
    confirm: z.string(),
  })
  .refine((v) => v.next === v.confirm, { path: ['confirm'], message: 'validation.passwordMismatch' })
  .refine((v) => v.next !== v.current, { path: ['next'], message: 'validation.passwordSame' })
export type PasswordForm = z.infer<typeof passwordSchema>
