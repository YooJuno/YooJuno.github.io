import { useLayoutEffect, useRef, useState } from 'react'
import { useGalleryNavigation } from '../hooks/useGalleryNavigation'
import GalleryArrow from './GalleryArrow'

export default function ScreenLightbox({ screens, index, onSelect, onClose }) {
  const dialog = useRef(null)
  const [originalSize, setOriginalSize] = useState(false)
  const screen = screens[index]
  const multiple = screens.length > 1
  const { move, onKeyDown, swipe } = useGalleryNavigation(index, screens.length, next => {
    setOriginalSize(false)
    onSelect(next)
  })

  useLayoutEffect(() => {
    const element = dialog.current
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    element.showModal()
    return () => {
      document.body.style.overflow = overflow
      if (element.open) element.close()
    }
  }, [])

  return (
    <dialog className="service-lightbox" ref={dialog} aria-labelledby="lightbox-heading"
      onClose={event => { if (!event.currentTarget.open) onClose() }}
      onKeyDown={event => {
        onKeyDown(event)
        if (event.key !== 'Tab') return
        const controls = event.currentTarget.querySelectorAll('button')
        const first = controls[0]
        const last = controls[controls.length - 1]
        const active = document.activeElement
        if (active === event.currentTarget || (event.shiftKey && active === first) || (!event.shiftKey && active === last)) {
          event.preventDefault()
          const target = event.shiftKey ? last : first
          target.focus()
        }
      }}
      onClick={event => {
        if (event.target !== dialog.current) return
        const bounds = dialog.current.getBoundingClientRect()
        if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.current.close()
      }}>
      <div className="service-lightbox-toolbar">
        {multiple && <div className="lightbox-navigation">
          <GalleryArrow previous move={move} />
          <span>{index + 1} / {screens.length}</span>
          <GalleryArrow move={move} />
        </div>}
        <h2 id="lightbox-heading" aria-live="polite" aria-atomic="true">
          {multiple && <span className="visually-hidden">{index + 1} / {screens.length} </span>}
          {screen.title}
        </h2>
        <button type="button" onClick={() => setOriginalSize(value => !value)} aria-controls="service-lightbox-image">
          {originalSize ? '화면에 맞춤' : '원본 크기'}
        </button>
        <button type="button" onClick={() => dialog.current.close()} aria-label="확대 화면 닫기" title="닫기 (Esc)">
          <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M6 18L18 6" />
          </svg>
        </button>
      </div>
      <div className={`lightbox-viewport${originalSize ? ' is-original' : ''}`} key={index}
        {...(originalSize ? {} : swipe)}>
        <img id="service-lightbox-image" src={screen.image} width={screen.width} height={screen.height} alt={screen.alt} />
      </div>
      {screen.caption && <p className="lightbox-caption" key={`caption-${index}`}>{screen.caption}</p>}
    </dialog>
  )
}
