import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigationType, useSearchParams } from 'react-router-dom'
import { getCachedSearchText, loadSearchText, posts } from '../../lib/posts'
import { BLOG_CATEGORIES, normalizeBlogCategory } from '../../lib/blogCategories'
import { indexPosts, searchPosts } from '../../lib/blogSearch'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import BlogDate from '../../components/BlogDate'
import '../../styles/pages/blog.css'

const categoryPostCounts = new Map()
for (const { category } of posts) {
  categoryPostCounts.set(category, (categoryPostCounts.get(category) ?? 0) + 1)
}
const categoryOptions = [
  { category: '', label: '전체', count: posts.length },
  ...BLOG_CATEGORIES.map(category => ({
    category,
    label: category,
    count: categoryPostCounts.get(category) ?? 0,
  })).sort((first, second) => second.count - first.count),
]

function Blog() {
  const [searchParams, setSearchParams] = useSearchParams()
  const location = useLocation()
  const navigationType = useNavigationType()
  const searchInput = useRef(null)
  const composing = useRef(false)
  const categoryNavigation = useRef(null)
  const urlQuery = searchParams.get('q') || ''
  const [searchDraft, setSearchDraft] = useState({ locationKey: location.key, value: urlQuery })
  const query = searchDraft.locationKey === location.key
    || (navigationType === 'REPLACE' && location.state?.blogSearch === true)
    ? searchDraft.value : urlQuery
  if (searchDraft.locationKey !== location.key) {
    setSearchDraft({ locationKey: location.key, value: query })
  }
  const requestedCategory = searchParams.get('category') || ''
  const activeCategory = normalizeBlogCategory(requestedCategory)
  const normalizedQuery = query.trim().toLowerCase()
  const [searchText, setSearchText] = useState(getCachedSearchText)
  const [searchError, setSearchError] = useState(false)

  useDocumentTitle(activeCategory ? `블로그 · ${activeCategory}` : undefined)

  useEffect(() => {
    const navigation = categoryNavigation.current
    const activeLink = navigation?.querySelector('[aria-current="page"]')
    if (!activeLink || navigation.scrollWidth <= navigation.clientWidth) return

    const navigationBounds = navigation.getBoundingClientRect()
    const linkBounds = activeLink.getBoundingClientRect()
    const rightEdge = navigationBounds.right - parseFloat(getComputedStyle(navigation).paddingRight)
    if (linkBounds.left < navigationBounds.left) {
      navigation.scrollLeft += linkBounds.left - navigationBounds.left
    } else if (linkBounds.right > rightEdge) {
      navigation.scrollLeft += linkBounds.right - rightEdge
    }
  }, [activeCategory])

  useEffect(() => {
    if (!searchParams.has('category') || (requestedCategory && requestedCategory === activeCategory)) return
    const next = new URLSearchParams(searchParams)
    if (activeCategory) next.set('category', activeCategory)
    else next.delete('category')
    setSearchParams(next, { replace: true, preventScrollReset: true, state: { blogFilter: true } })
  }, [activeCategory, requestedCategory, searchParams, setSearchParams])

  useEffect(() => {
    if (!normalizedQuery || searchText) return undefined
    let current = true
    loadSearchText().then(
      text => {
        if (current) {
          setSearchText(text)
          setSearchError(false)
        }
      },
      () => { if (current) setSearchError(true) },
    )
    return () => { current = false }
  }, [normalizedQuery, searchText])

  const index = useMemo(() => indexPosts(posts, searchText), [searchText])
  const filtered = searchPosts(index, normalizedQuery, activeCategory)

  const searching = Boolean(normalizedQuery && !searchText && !searchError)
  const resultParams = new URLSearchParams(searchParams)
  if (query) resultParams.set('q', query)
  else resultParams.delete('q')
  const resultSearch = resultParams.toString()
  const categoryParams = category => {
    const next = new URLSearchParams(resultParams)
    if (category) next.set('category', category)
    else next.delete('category')
    return next
  }
  const updateQuery = value => {
    setSearchDraft({ locationKey: location.key, value })
    if (composing.current || urlQuery === value) return
    const next = new URLSearchParams(searchParams)
    if (value) next.set('q', value)
    else next.delete('q')
    setSearchParams(next, { replace: true, preventScrollReset: true, state: { blogSearch: true } })
  }

  return (
    <main className="section blog-main" id="main-content" tabIndex={-1}>
      <div className="container">
        <header className="section-head">
          <h1>블로그</h1>
          <form className="blog-controls" role="search" onSubmit={event => {
            event.preventDefault()
            if (!composing.current) searchInput.current?.blur()
          }}>
            <label className="visually-hidden" htmlFor="blog-search">글 검색</label>
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6">
              <circle cx="8" cy="8" r="6" />
              <path d="m12.5 12.5 5 5" />
            </svg>
            <input
              id="blog-search"
              className="blog-search"
              ref={searchInput}
              type="search"
              placeholder="글 검색"
              enterKeyHint="search"
              onCompositionStart={() => { composing.current = true }}
              onCompositionEnd={event => {
                composing.current = false
                updateQuery(event.currentTarget.value)
              }}
              value={query}
              onChange={event => updateQuery(event.target.value)}
            />
            {query && (
              <button className="blog-search-clear" type="button" aria-label="검색어 지우기" onClick={() => {
                updateQuery('')
                searchInput.current?.focus()
              }}>×</button>
            )}
          </form>
        </header>

        <nav className="blog-filters" aria-label="글 분류">
          <div className="blog-category-links" ref={categoryNavigation}>
            {categoryOptions.map(({ category, label, count }) => (
              <Link
                key={category || 'all'}
                to={{ pathname: location.pathname, search: categoryParams(category).toString() }}
                state={{ blogFilter: true }}
                preventScrollReset
                aria-current={activeCategory === category ? 'page' : undefined}
                aria-label={`${label}, 글 ${count}개`}
              >
                {label}<span className="blog-category-count">{count}</span>
              </Link>
            ))}
          </div>
          <label className="blog-category-picker">
            <span className="visually-hidden">전체 분류에서 선택</span>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
              <path d="m4 7 5 5 5-5" />
            </svg>
            <select value={activeCategory} onChange={event => {
              setSearchParams(categoryParams(event.target.value), {
                preventScrollReset: true,
                state: { blogFilter: true },
              })
            }}>
              {categoryOptions.map(({ category, label, count }) => (
                <option key={category} value={category}>{label} ({count})</option>
              ))}
            </select>
          </label>
        </nav>

        <section aria-label={`${activeCategory || '전체'} 글`}>
          <p className={normalizedQuery ? 'blog-search-status' : 'visually-hidden'} role="status">
            {searching ? '본문 검색 중…' : `${filtered.length}개의 글`}
          </p>
          {searchError && normalizedQuery && <p className="blog-search-error" role="alert">본문 검색을 불러오지 못했습니다. 제목·요약·키워드로 검색한 결과입니다.</p>}

          <div className="blog-list" aria-busy={searching}>
            {!searching && filtered.length === 0 && (
              <div className="empty">
                <p>{normalizedQuery ? '검색 결과가 없습니다.' : activeCategory ? `“${activeCategory}” 카테고리에 등록된 글이 없습니다.` : '아직 등록된 글이 없습니다.'}</p>
                {normalizedQuery && <button type="button" className="text-button" onClick={() => updateQuery('')}>검색어 지우기</button>}
                {activeCategory && <Link
                  to={{ pathname: location.pathname, search: categoryParams('').toString() }}
                  state={{ blogFilter: true }}
                  preventScrollReset
                >전체 분류에서 보기</Link>}
              </div>
            )}
            {filtered.map(post => (
              <Link
                className="post-card post-link-card"
                key={post.slug}
                to={`/blog/${post.slug}`}
                state={{ from: `${location.pathname}${resultSearch ? `?${resultSearch}` : ''}` }}
                aria-label={`${post.title} 자세히 보기`}
              >
                <h2>{post.title}</h2>
                <div className="post-meta">
                  <span className="post-category">{post.category}</span>
                  <BlogDate date={post.date} />
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </main>
  )
}

export default Blog
