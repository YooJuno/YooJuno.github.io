import { Link } from 'react-router-dom'
import useDocumentTitle from '../hooks/useDocumentTitle'
import profile from '../content/portfolio/profile.json'
import '../styles/pages/home.css'

function Home() {
  useDocumentTitle()
  return (
    <main className="home-main" id="main-content" tabIndex={-1}>
      <div className="container">
        <header>
          <img src="/favicon.ico" alt="" width="60" height="60" />
          <div>
            <h1>{profile.name}</h1>
            <p>{profile.role}</p>
          </div>
        </header>
        <nav className="home-actions" aria-label="주요 페이지">
          <Link className="home-link" to="/portfolio">포트폴리오<span aria-hidden="true">→</span></Link>
          <Link className="home-link" to="/blog">블로그<span aria-hidden="true">→</span></Link>
          <Link className="home-link" to="/web-service">웹서비스<span aria-hidden="true">→</span></Link>
          <Link className="home-link" to="/utilities">유틸리티<span aria-hidden="true">→</span></Link>
        </nav>
      </div>
    </main>
  )
}

export default Home
