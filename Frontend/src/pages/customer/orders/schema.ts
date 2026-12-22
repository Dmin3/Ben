import { z } from 'zod'

/** 추가 정보 요청·검품 확인에 대한 고객 답변 */
export const replySchema = z.object({ reply: z.string().trim().min(1, 'validation.reply').max(500) })
