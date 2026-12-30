import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import ScreenLightbox from '../../components/ScreenLightbox'
import GalleryArrow from '../../components/GalleryArrow'
import { useGalleryNavigation } from '../../hooks/useGalleryNavigation'

const reducedMotionQuery = '(prefers-reduced-motion: reduce)'

function subscribeToMotionPreference(onChange) {
  const preference = window.matchMedia(reducedMotionQuery)
  preference.addEventListener('change', onChange)
  return () => preference.removeEventListener('change', onChange)
}

function prefersReducedMotion() {
  return window.matchMedia(reducedMotionQuery).matches
}

export default function UtilityGallery({ screens }) {
  const [index, setIndex] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const viewer = useRef(null)
  const strip = useRef(null)
  const screen = screens[index]
  const multiple = screens.length > 1
  const reducedMotion = useSyncExternalStore(subscribeToMotionPreference, prefersReducedMotion)
  const stageImage = !reducedMotion && !expanded ? screen.animation ?? screen.image : screen.image
  const { move, onKeyDown, swipe } = useGalleryNavigation(index, screens.length, setIndex)

  useLayoutEffect(() => {
    const row = strip.current
    if (!row) return
    const active = row.children[index]
    if (row.contains(document.activeElement)) active.focus({ preventScroll: true })
    // Keep only the thumbnail row moving, never the page.
    const rect = active.getBoundingClientRect()
    const bounds = row.getBoundingClientRect()
    if (rect.left < bounds.left) row.scrollLeft += rect.left - bounds.left
    if (rect.right > bounds.right) row.scrollLeft += rect.right - bounds.right
  }, [index])

  useEffect(() => {
    if (!multiple || expanded) return
    function handleKey(event) {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
      if (event.target !== document.body && event.target.id !== 'main-content') return
      const rect = viewer.current.getBoundingClientRect()
      const center = rect.top + rect.height / 2
      if (center > 0 && center < window.innerHeight) onKeyDown(event)
    }
    document.addEventListener('keydown', handleKey)
    return () => document.removeEventListener('keydown', handleKey)
  }, [expanded, multiple, onKeyDown])

  return (
    <section className="utility-gallery" id="screens" aria-label="사용 화면">
      <figure className="utility-gallery-figure" id={screen.id}>
        <div className="utility-gallery-viewer" ref={viewer} onKeyDown={onKeyDown}>
          <button className={`utility-gallery-stage${multiple ? '' : ' is-single'}`} type="button"
            onClick={() => setExpanded(true)} aria-label={`${screen.title} 화면 확대`} aria-haspopup="dialog" {...swipe}>
            <img key={stageImage} src={stageImage} alt={screen.alt} width={screen.width} height={screen.height} decoding="async" fetchpriority={index === 0 ? 'high' : 'auto'} />
            <span className="utility-gallery-enlarge">확대 ↗</span>
          </button>
          {multiple && <>
            <GalleryArrow previous move={move} />
            <div className="utility-gallery-choices" ref={strip} role="group" aria-label="사용 화면 선택">
              {screens.map((item, position) => (
                <button key={item.id} type="button" aria-pressed={index === position} tabIndex={index === position ? 0 : -1}
                  aria-label={`${position + 1}. ${item.title}`} title={item.title}
                  onClick={() => {
                    setIndex(position)
                    viewer.current.scrollIntoView({ block: 'nearest', behavior: 'instant' })
                  }}>
                  <img src={item.image} alt="" width={item.width} height={item.height} loading="lazy" decoding="async" />
                </button>
              ))}
            </div>
            <GalleryArrow move={move} />
          </>}
        </div>
        <figcaption className="utility-gallery-caption" aria-live="polite" aria-atomic="true">
          <div>
            <h2>
              {multiple && <span className="utility-gallery-position">{index + 1} / {screens.length}</span>}
              {screen.title}
            </h2>
            <p>{screen.caption}</p>
            {screen.source && <a className="utility-gallery-source" href={screen.source.url} target="_blank" rel="noopener noreferrer">{screen.source.label}</a>}
          </div>
          {screen.annotations.length > 0 && <ul>{screen.annotations.map(annotation => <li key={annotation}>{annotation}</li>)}</ul>}
        </figcaption>
      </figure>
      {expanded && <ScreenLightbox screens={screens} index={index} onSelect={setIndex} onClose={() => setExpanded(false)} />}
    </section>
  )
}
