export default function GalleryArrow({ previous = false, move }) {
  const label = previous ? '이전 이미지' : '다음 이미지'
  return (
    <button className={`gallery-arrow ${previous ? 'is-prev' : 'is-next'}`} type="button"
      aria-label={label} aria-keyshortcuts={previous ? 'ArrowLeft' : 'ArrowRight'}
      title={`${label} (${previous ? '←' : '→'})`} onClick={() => move(previous ? -1 : 1)}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={previous ? 'M15 5l-7 7 7 7' : 'M9 5l7 7-7 7'} />
      </svg>
    </button>
  )
}
