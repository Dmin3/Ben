import { z } from 'zod'

// 에러 메시지는 번역 키. Field 컴포넌트가 화면 언어로 바꿔 보여준다

/** 새 비밀번호: BE 최소 10자에 맞추고 영문·숫자를 섞게 한다 */
export const newPassword = z
  .string()
  .min(10, 'validation.passwordMin')
  .max(128, 'validation.passwordMax')
  .regex(/[A-Za-z]/, 'validation.passwordLetter')
  .regex(/\d/, 'validation.passwordDigit')

/** 관리자가 적는 사유 (필수) */
export const reasonText = z.string().trim().min(1, 'adminPages.validation.reason').max(500)

/** 확인 창(ask)의 사유 칸: 필수일 때만 검사 */
export const askSchema = (reasonRequired?: boolean) => z.object({ reason: reasonRequired ? reasonText : z.string().trim().max(500) })
export type AskForm = z.infer<ReturnType<typeof askSchema>>
