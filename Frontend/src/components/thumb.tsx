/**
 * 제작·사입상품 사진의 썸네일. src는 원본 주소이고, 썸네일을 못 만드는 사진(422·503)은 원본으로 바꿔 보여 준다.
 * 올리기 전 사진(blob:)은 서버에 없어 그대로 쓴다
 * ponytail: 썸네일은 긴 쪽 360px 하나뿐이라 큰 칸(제작상품 카드, 휴대폰의 사입 사진)은 흐릴 수 있다. BE가 더 큰 크기를 주면 여기서 고른다
 */
export function Thumb({ src, className = 'size-full object-cover' }: { src: string; className?: string }) {
  return (
    <img
      src={src.startsWith('/api/') ? `${src}?size=thumb` : src}
      alt=""
      loading="lazy"
      className={className}
      onError={(e) => {
        if (e.currentTarget.getAttribute('src') !== src) e.currentTarget.src = src
      }}
    />
  )
}
