import { Link } from 'react-router'

/** 통합 검색 결과 한 묶음 (관리자·고객 공통). 없으면 - */
export function SearchResults({ items }: { items: { id: string; label: string; to: string; note?: string }[] }) {
  if (items.length === 0) return <p className="py-4 text-center text-sm text-muted-foreground">-</p>
  return (
    <ul className="divide-y divide-divider">
      {items.map((it) => (
        <li key={it.id}>
          <Link to={it.to} className="flex items-center gap-2 py-2.5 text-sm hover:underline">
            <span className="min-w-0 flex-1 truncate">{it.label}</span>
            {it.note && <span className="text-xs text-muted-foreground tabular-nums">{it.note}</span>}
          </Link>
        </li>
      ))}
    </ul>
  )
}
