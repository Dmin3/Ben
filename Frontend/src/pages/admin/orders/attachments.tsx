import { FilePreview } from '@/components/file-preview'
import { fileUrl, type OrderFile } from '@/lib/orders'

/** 오더 첨부 목록 */
export function Attachments({ orderId, files }: { orderId: string; files: OrderFile[] }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-3">
      {files.map((f) => (
        <FilePreview key={f.id} name={f.name} type={f.type} url={fileUrl(orderId, f.id, true)} />
      ))}
    </div>
  )
}
