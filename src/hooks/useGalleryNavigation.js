import { useRef } from 'react'

export function useGalleryNavigation(index, count, select) {
  const start = useRef(null)
  const swiped = useRef(false)

  function move(step) {
    if (count > 1) select((index + step + count) % count)
  }

  function onKeyDown(event) {
    if (count < 2 || event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.shiftKey) return
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    event.preventDefault()
    move(event.key === 'ArrowLeft' ? -1 : 1)
  }

  const swipe = {
    onPointerDown() {
      swiped.current = false
    },
    onTouchStart(event) {
      start.current = event.touches.length === 1 ? event.touches[0] : null
    },
    onTouchCancel() {
      start.current = null
    },
    onTouchEnd(event) {
      const touch = start.current
      start.current = null
      if (!touch || event.touches.length || window.visualViewport?.scale > 1) return
      const dx = event.changedTouches[0].clientX - touch.clientX
      const dy = event.changedTouches[0].clientY - touch.clientY
      if (Math.abs(dx) < 42 || Math.abs(dx) < Math.abs(dy) * 1.5) return
      swiped.current = true
      move(dx < 0 ? 1 : -1)
    },
    onClickCapture(event) {
      // Some touch browsers synthesize a click after a swipe.
      if (swiped.current && event.detail > 0) {
        swiped.current = false
        event.stopPropagation()
      }
    },
  }
  return { move, onKeyDown, swipe: count > 1 ? swipe : {} }
}
