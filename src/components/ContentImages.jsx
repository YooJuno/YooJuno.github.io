import { useEffect, useState } from 'react'
import ScreenLightbox from './ScreenLightbox'

// Markdown images live in rendered HTML. Keep each post or portfolio project separate.
export default function ContentImages({ containerRef, selector, title }) {
  const [gallery, setGallery] = useState(null)

  useEffect(() => {
    const container = containerRef.current
    const images = [...container.querySelectorAll(selector)].filter(image =>
      !image.closest('a, button, .campus2-maps, [data-blog-embed], [aria-hidden="true"]')
    )

    function open(event) {
      if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return
      event.preventDefault()
      const image = event.currentTarget
      const group = image.closest('.project-detail, .career-card, .post-content') || container
      const heading = title || group.querySelector('.title, h3')?.textContent || '프로젝트 이미지'
      const items = images.filter(item => group.contains(item))
      const screens = items.map(item => ({
        title: heading,
        image: item.currentSrc || item.src,
        alt: item.alt,
        caption: item.closest('figure')?.querySelector('figcaption')?.textContent.trim() || item.alt,
      }))
      image.focus({ preventScroll: true })
      setGallery({ screens, index: items.indexOf(image) })
    }

    images.forEach(image => {
      image.tabIndex = 0
      image.setAttribute('role', 'button')
      image.setAttribute('aria-haspopup', 'dialog')
      image.setAttribute('aria-label', `${image.alt || '이미지'} 확대 보기`)
      image.addEventListener('click', open)
      image.addEventListener('keydown', open)
    })
    return () => images.forEach(image => {
      image.removeEventListener('click', open)
      image.removeEventListener('keydown', open)
    })
  }, [containerRef, selector, title])

  return gallery && <ScreenLightbox screens={gallery.screens} index={gallery.index}
    onSelect={index => setGallery({ ...gallery, index })} onClose={() => setGallery(null)} />
}
