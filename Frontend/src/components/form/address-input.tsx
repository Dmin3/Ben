import { useEffect, useRef, useState, type Ref } from 'react'
import { useTranslation } from 'react-i18next'
import { Input } from '@/components/ui/input'
import { joinAddress, loadPostcode, splitAddress } from '@/lib/address'

const POPUP = { width: 500, height: 600 }

/**
 * 한국 주소 칸. 누르면 카카오 주소 검색 창이 뜨고, 고르면 주소가 들어간 뒤 상세 주소 칸으로 넘어간다.
 * 검색을 불러오지 못하면(오프라인·차단) 직접 칠 수 있게 풀어 준다
 */
export function AddressInput({ id, value, onChange, invalid, ref }: { id: string; value: string; onChange: (v: string) => void; invalid?: boolean; ref?: Ref<HTMLInputElement> }) {
  const { t } = useTranslation()
  const [manual, setManual] = useState(false)
  const detailInput = useRef<HTMLInputElement>(null)
  const { base, detail } = splitAddress(value)

  // 누른 뒤에 불러오면 창이 늦게 떠서 브라우저가 막을 수 있다. 미리 받아 둔다
  useEffect(() => {
    loadPostcode().catch(() => setManual(true))
  }, [])

  const search = async () => {
    const Postcode = await loadPostcode().catch(() => null)
    if (!Postcode) return setManual(true)
    new Postcode({
      ...POPUP,
      oncomplete: (d) => {
        onChange(`(${d.zonecode}) ${d.roadAddress || d.address}`)
        setTimeout(() => detailInput.current?.focus()) // 상세 주소 칸이 그려진 다음
      },
    }).open({
      left: window.screenX + (window.outerWidth - POPUP.width) / 2,
      top: window.screenY + (window.outerHeight - POPUP.height) / 2,
      popupKey: 'address', // 여러 번 눌러도 창은 하나
    })
  }

  if (manual)
    return (
      <>
        <Input id={id} ref={ref} value={value} maxLength={500} onChange={(e) => onChange(e.target.value)} aria-invalid={invalid} placeholder={t('common.address.manual')} />
        <p className="text-xs text-muted-foreground">{t('common.address.failed')}</p>
      </>
    )
  return (
    <div className="space-y-2">
      <Input
        id={id}
        ref={ref}
        readOnly
        value={base}
        title={base}
        className="cursor-pointer"
        aria-invalid={invalid}
        placeholder={t('common.address.search')}
        onClick={search}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return
          e.preventDefault() // 폼 저장 대신 검색 열기
          void search()
        }}
      />
      {detail !== undefined && (
        <Input
          ref={detailInput}
          value={detail}
          maxLength={200}
          onChange={(e) => onChange(joinAddress(base, e.target.value))}
          aria-label={t('common.address.detail')}
          placeholder={t('common.address.detail')}
        />
      )}
    </div>
  )
}
