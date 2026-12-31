import { BrowserRouter, Routes, Route, Link, Navigate, NavLink, useLocation } from 'react-router-dom'
import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import Home from './pages/Home.jsx'

const Portfolio = lazy(() => import('./pages/Portfolio.jsx'))
const Utilities = lazy(() => import('./pages/utilities/Utilities.jsx'))
const UtilityDetail = lazy(() => import('./pages/utilities/UtilityDetail.jsx'))
const Blog = lazy(() => import('./pages/blog/Blog.jsx'))
const Post = lazy(() => import('./pages/blog/Post.jsx'))
const Campus2Viewer = lazy(() => import('./pages/blog/Campus2Viewer.jsx'))

const WebService = lazy(() => import('./pages/webservice/WebService.jsx'))
const WebServiceBlog = lazy(() => import('./pages/webservice/WebServiceBlog.jsx'))
const WebServiceCctv = lazy(() => import('./pages/webservice/WebServiceCctv.jsx'))
const WebServiceVideo = lazy(() => import('./pages/webservice/WebServiceVideo.jsx'))
const WebServiceBtc = lazy(() => import('./pages/webservice/WebServiceBtc.jsx'))
const WebServiceHellog = lazy(() => import('./pages/webservice/WebServiceHellog.jsx'))
const WebServiceGuitarStudio = lazy(() => import('./pages/webservice/WebServiceGuitarStudio.jsx'))
const WebServiceMoim = lazy(() => import('./pages/webservice/WebServiceMoim.jsx'))
const WebServiceMapEditor = lazy(() => import('./pages/webservice/WebServiceMapEditor.jsx'))

const NotFound = lazy(() => import('./pages/NotFound.jsx'))
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { BLOG_CATEGORIES } from './lib/blogCategories'
import { normalizePathname } from './lib/routeMeta'

const ScrollToTop = () => {
  const location = useLocation()
  const previousLocation = useRef(location)

  useEffect(() => {
    const previous = previousLocation.current
    previousLocation.current = location
    const blogControlUpdate = normalizePathname(location.pathname) === '/blog'
      && normalizePathname(previous.pathname) === '/blog'
      && previous.search !== location.search && previous.hash === location.hash
      && (location.state?.blogFilter === true
        || new URLSearchParams(previous.search).get('category') === new URLSearchParams(location.search).get('category'))
    if (blogControlUpdate) return
    if (!location.hash && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur()
    }
    // 프리렌더 도입 후 /portfolio/ 처럼 끝 슬래시가 붙은 주소로도 들어온다.
    const isPageAnchor = Boolean(location.hash)
      || (normalizePathname(location.pathname) === '/portfolio'
        && new URLSearchParams(location.search).has('section'))
    if (!isPageAnchor) {
      window.scrollTo(0, 0)
    }
  }, [location])

  return null
}

// 네비게이션 구조. 모바일에서는 아코디언으로 하위 메뉴를 접어 둔다.
const NAV_SECTIONS = [
  {
    id: 'portfolio',
    to: '/portfolio',
    label: '포트폴리오',
    items: [
      { to: '/portfolio?section=about', label: '소개' },
      { to: '/portfolio?section=background', label: '기본 정보' },
      { to: '/portfolio?section=career', label: '경력' },
      { to: '/portfolio?section=activities', label: '논문과 활동' },
      { to: '/portfolio?section=project-library', label: '프로젝트' },
    ],
  },
  {
    id: 'blog',
    to: '/blog',
    label: '블로그',
    items: BLOG_CATEGORIES.map(category => ({
      to: `/blog?${new URLSearchParams({ category })}`,
      label: category,
    })),
  },
  {
    id: 'web-service',
    to: '/web-service',
    label: '웹서비스',
    items: [
      { to: '/web-service/guitar-studio', label: 'JUNO Studio' },
      { to: '/web-service/moim', label: '모임 · moim' },
      { to: '/web-service/blog', label: '블로그' },
      { to: '/web-service/cctv-streaming', label: 'CCTV Streaming' },
      { to: '/web-service/video-chatting', label: 'Video Chatting' },
      { to: '/web-service/bitcoin-auto-trader', label: 'Bitcoin Auto Trader' },
      { to: '/web-service/hellog', label: 'HelloG' },
    ],
  },
  {
    id: 'utilities',
    to: '/utilities',
    label: '유틸리티',
    items: [
      { to: '/utilities/mobius', label: 'Möbius' },
      { to: '/utilities/lidar-studio', label: 'LiDAR Studio' },
      { to: '/utilities/map-editor', label: 'Map Editor' },
      { to: '/utilities/ubuntu-status-bar', label: 'Ubuntu Status Bar' },
      { to: '/utilities/volidge', label: 'Volidge' },
      { to: '/utilities/capture-board-viewer', label: 'Capture Viewer' },
      { to: '/utilities/wifi-analyzer', label: 'WiFi Analyzer' },
    ],
  },
]

const SiteNav = () => {
  const [isOpen, setIsOpen] = useState(false)
  const [expandedId, setExpandedId] = useState('')
  const navRef = useRef(null)
  const toggleRef = useRef(null)

  useEffect(() => {
    if (!isOpen && !expandedId) return undefined
    const onOutside = event => {
      if (!navRef.current?.contains(event.target)) {
        setIsOpen(false)
        setExpandedId('')
      }
    }
    const onEscape = event => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      const target = isOpen ? toggleRef.current
        : navRef.current?.querySelector(`[aria-controls="nav-menu-${expandedId}"]`)
      setIsOpen(false)
      setExpandedId('')
      target?.focus()
    }
    document.addEventListener('pointerdown', onOutside)
    document.addEventListener('keydown', onEscape)
    return () => {
      document.removeEventListener('pointerdown', onOutside)
      document.removeEventListener('keydown', onEscape)
    }
  }, [isOpen, expandedId])

  useEffect(() => {
    const viewport = window.matchMedia('(max-width: 700px)')
    const reset = () => {
      setIsOpen(false)
      setExpandedId('')
    }
    viewport.addEventListener('change', reset)
    return () => viewport.removeEventListener('change', reset)
  }, [])

  const closeMenu = () => {
    setIsOpen(false)
    setExpandedId('')
  }

  const navClass = ({ isActive }) => `nav-link${isActive ? ' is-active' : ''}`

  return (
    <nav className="site-nav" aria-label="주요 메뉴" ref={navRef} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) closeMenu()
    }}>
      <div className="container nav-inner">
        <Link className="brand" onClick={closeMenu} to="/" aria-label="홈으로 이동">
          Yoo Juno<span aria-hidden="true">.</span>
        </Link>

        <div className="nav-shortcuts">
          <NavLink className={navClass} to="/portfolio" onClick={closeMenu}>포트폴리오</NavLink>
          <NavLink className={navClass} to="/blog" onClick={closeMenu}>블로그</NavLink>
        </div>
        <button
          ref={toggleRef}
          className={`nav-toggle${isOpen ? ' is-open' : ''}`}
          type="button"
          aria-label={isOpen ? '메뉴 닫기' : '메뉴 열기'}
          aria-expanded={isOpen}
          aria-controls="primary-navigation"
          onClick={() => {
            setIsOpen((open) => !open)
            setExpandedId('')
          }}
        >
          <span />
          <span />
        </button>

        <div
          className={`nav-links${isOpen ? ' is-open' : ''}`}
          id="primary-navigation"
          onClick={(event) => {
            if (event.target.closest('a')) closeMenu()
          }}
        >
          {NAV_SECTIONS.map((section) => {
            const expanded = expandedId === section.id

            return (
              <div
                className={`nav-item dropdown${expanded ? ' is-expanded' : ''}`}
                key={section.id}
                onFocus={() => { if (expandedId !== section.id) setExpandedId('') }}
              >
                <NavLink className={navClass} to={section.to}>
                  {section.label}
                </NavLink>
                <button
                  className="dropdown-toggle"
                  type="button"
                  aria-label={`${section.label} 하위 메뉴 ${expanded ? '접기' : '펼치기'}`}
                  aria-expanded={expanded}
                  aria-controls={`nav-menu-${section.id}`}
                  onClick={() => setExpandedId(expanded ? '' : section.id)}
                ></button>
                <div className="dropdown-menu" id={`nav-menu-${section.id}`} hidden={!expanded}>
                  {section.items.map((item) => (
                    <Link key={item.to} to={item.to}>
                      {item.label}
                    </Link>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </nav>
  )
}

// 오류 경계를 경로별로 두어, 한 페이지에서 예외가 나도 네비게이션/푸터는 살아 있고
// 다른 경로로 이동하면 key 변경으로 경계가 다시 마운트되며 자동 복구된다.
const AppRoutes = () => {
  const location = useLocation()

  return (
    <ErrorBoundary key={location.pathname}>
      <Suspense fallback={<main className="section" id="main-content" tabIndex={-1} aria-busy="true"><div className="container"><p role="status">페이지를 불러오는 중입니다.</p></div></main>}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/portfolio" element={<Portfolio />} />
          <Route path="/utilities" element={<Utilities />} />
          <Route path="/utilities/:slug" element={<UtilityDetail />} />
          <Route path="/blog" element={<Blog />} />
          <Route path="/blog/lego-loam" element={
            <Navigate replace state={location.state} to={{ pathname: '/blog/loam/', search: location.search, hash: location.hash || '#lego-loam' }} />
          } />
          <Route path="/blog/:slug" element={<Post />} />
          <Route path="/blog/elevator-lio/campus2" element={<Campus2Viewer />} />
          <Route path="/web-service" element={<WebService />} />
          <Route path="/web-service/guitar-studio" element={<WebServiceGuitarStudio />} />
          <Route path="/web-service/moim" element={<WebServiceMoim />} />
          <Route path="/web-service/map-editor" element={<WebServiceMapEditor />} />
          <Route path="/web-service/blog" element={<WebServiceBlog />} />
          <Route path="/web-service/cctv-streaming" element={<WebServiceCctv />} />
          <Route path="/web-service/video-chatting" element={<WebServiceVideo />} />
          <Route path="/web-service/bitcoin-auto-trader" element={<WebServiceBtc />} />
          <Route path="/web-service/hellog" element={<WebServiceHellog />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  )
}

function App() {
  return (
    <BrowserRouter>
      <div className="page">
        <a className="skip-link" href="#main-content" onClick={event => {
          const content = document.getElementById('main-content')
          if (!content) return
          event.preventDefault()
          content.focus({ preventScroll: true })
          content.scrollIntoView({ behavior: 'instant', block: 'start' })
        }}>본문으로 건너뛰기</a>
        <SiteNav />
        <ScrollToTop />
        <AppRoutes />
        <footer className="site-footer">
          <div className="container">
            <p>© 2026 Junho Yoo</p>
            <button type="button" onClick={() => {
              document.getElementById('main-content')?.focus({ preventScroll: true })
              window.scrollTo({ top: 0 })
            }}>맨 위로 ↑</button>
          </div>
        </footer>
      </div>
    </BrowserRouter>
  )
}

export default App
