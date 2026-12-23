import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'

/** 상세 화면 위쪽의 "목록으로" 링크 */
export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link to={to} className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" />
      {label}
    </Link>
  )
}
