import { useState, type ReactNode, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

/** accept 문자열(.xlsx, image/*, application/pdf)에 맞는 파일인지. 끌어다 놓은 파일은 input의 accept를 거치지 않는다 */
const accepts = (file: File, accept: string) =>
  accept.split(',').some((a) => (a.startsWith('.') ? file.name.toLowerCase().endsWith(a) : a.endsWith('/*') ? file.type.startsWith(a.slice(0, -1)) : file.type === a))

/**
 * 파일 올리기 공통 부품: 눌러서 고르기와 끌어다 놓기. 형식·크기·개수를 여기서 거르고 통과한 파일만 onFiles로 넘긴다.
 * 모양은 className과 children으로 정한다. 끄는 중에는 data-dragging이 붙는다
 */
export function FilePicker({
  accept,
  onFiles,
  maxMB = 10,
  room = Infinity,
  multiple = true,
  disabled,
  label,
  inputRef,
  className,
  children,
}: {
  accept: string
  onFiles: (files: File[]) => void
  maxMB?: number
  /** 더 올릴 수 있는 개수 */
  room?: number
  multiple?: boolean
  disabled?: boolean
  label?: string
  inputRef?: Ref<HTMLInputElement>
  className?: string
  children: ReactNode
}) {
  const { t } = useTranslation()
  const [dragging, setDragging] = useState(false)

  const take = (list: FileList | null) => {
    const picked = [...(list ?? [])].slice(0, multiple ? undefined : 1)
    const valid = picked.filter((f) => accepts(f, accept) && f.size <= maxMB * 1024 * 1024)
    if (valid.length < picked.length) toast.error(t('common.upload.rejected', { count: picked.length - valid.length, mb: maxMB }))
    if (valid.length > room) toast.error(t('common.upload.over', { count: valid.length - Math.max(0, room) }))
    const files = valid.slice(0, Math.max(0, room))
    if (files.length) onFiles(files)
  }

  return (
    <label
      data-dragging={dragging || undefined}
      onDragOver={(e) => {
        e.preventDefault()
        if (!disabled) setDragging(true)
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault()
        setDragging(false)
        if (!disabled) take(e.dataTransfer.files)
      }}
      className={cn(
        'cursor-pointer has-focus-visible:ring-3 has-focus-visible:ring-ring/50 data-dragging:border-primary data-dragging:bg-accent',
        disabled && 'pointer-events-none opacity-50',
        className,
      )}
    >
      {children}
      <input
        ref={inputRef}
        type="file"
        className="sr-only"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        aria-label={label}
        onChange={(e) => {
          take(e.target.files)
          e.target.value = '' // 같은 파일을 다시 고를 수 있게
        }}
      />
    </label>
  )
}
