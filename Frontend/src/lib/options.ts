import type { ParseKeys } from 'i18next'
import i18n from '@/i18n'

// 사이즈·색상 목록. 관리자 사입 품목 등록과 고객 새 오더가 같이 쓴다. 목록에 없는 값은 직접 넣는다

export const SIZES = {
  apparel: ['FREE', 'XS', 'S', 'M', 'L', 'XL', '2XL', '3XL', '4XL'],
  shoes: Array.from({ length: 15 }, (_, i) => String(220 + i * 5)),
  bag: ['FREE', '미니', '스몰', '미디엄', '라지'],
  goods: ['FREE', 'S', 'M', 'L'],
  living: ['FREE', '소', '중', '대'],
  etc: ['FREE', 'S', 'M', 'L'],
}
/** 하의는 허리 인치도 고른다 */
const WAIST = Array.from({ length: 11 }, (_, i) => String(26 + i))

/** 새 오더 품목 분류(lib/categories)에 맞는 사이즈 */
export function orderSizes(category: string) {
  if (category === 'apparel-bottom') return [...SIZES.apparel, ...WAIST]
  if (category.startsWith('apparel')) return SIZES.apparel
  return category === 'bag' ? SIZES.bag : SIZES.etc
}

export const COLORS = [
  ['블랙', '#1f2430'], ['화이트', '#ffffff'], ['아이보리', '#f5efdf'], ['그레이', '#9aa0aa'], ['베이지', '#d9c3a0'], ['브라운', '#7a5236'], ['네이비', '#1f2f56'], ['블루', '#2f6fdb'],
  ['그린', '#2e8b57'], ['카키', '#6b6b3a'], ['옐로우', '#f2c230'], ['오렌지', '#ee7f2d'], ['레드', '#d0342c'], ['핑크', '#f19bb5'], ['퍼플', '#7d53b5'],
].map(([name, hex]) => ({ name, hex }))

/** 색상·사이즈는 한국어 이름으로 저장하고, 화면에만 고른 언어로 보인다. 목록에 없는 값은 그대로 */
export const optionLabel = (name: string) => {
  const key = `common.options.${name}`
  return i18n.exists(key) ? i18n.t(key as ParseKeys) : name
}
/** 입력칸에 적힌 글자를 저장할 이름으로 되돌린다 */
export const optionName = (text: string, names: string[]) => names.find((n) => optionLabel(n) === text) ?? text
