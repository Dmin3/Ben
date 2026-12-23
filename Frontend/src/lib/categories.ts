import i18n from '@/i18n'

// 품목 분류. 새 오더 접수와 제작상품(OEM)이 같은 값을 쓴다 (BE는 자유 문자열로 저장)
export const categories = ['apparel-outer', 'apparel-top', 'apparel-bottom', 'bag', 'goods', 'etc'] as const

/** 목록에 없는 값(직접 입력·예전 값)은 그대로 보여준다 */
export const categoryLabel = (value: string) => {
  const known = categories.find((c) => c === value)
  return known ? i18n.t(`common.categories.${known}`) : value
}
export const categoryOptions = () => categories.map((value) => ({ value: value as string, label: categoryLabel(value) }))
