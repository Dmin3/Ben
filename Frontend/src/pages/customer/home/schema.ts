import { z } from 'zod'

const MAX_TOTAL = 10 * 1024 * 1024

/** 엑셀로 일괄 등록 (BE: 파일 1~10개, 합계 10MB, 메모 2,000자) */
export const bulkUploadSchema = z.object({
  files: z
    .array(z.instanceof(File))
    .min(1, 'validation.uploadFile')
    .max(10, 'validation.filesMax')
    .refine((l) => l.reduce((s, f) => s + f.size, 0) <= MAX_TOTAL, 'validation.filesTotal'),
  memo: z.string().trim().max(2000, 'validation.max2000'),
})
export type BulkUploadForm = z.infer<typeof bulkUploadSchema>
