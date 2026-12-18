import { Link } from 'react-router-dom'
import GitHubMark from './GitHubMark'
import '../styles/components/project-index.css'

export default function ProjectIndex({ title, entries }) {
  return (
    <main className="section catalog-index" id="main-content" tabIndex={-1}>
      <div className="container">
        <header className="section-head">
          <h1>{title}</h1>
        </header>
        <ul className="catalog-list" role="list">
          {entries.map(({ id, title, route, summary, github, site, siteLabel = '사이트 열기' }) => (
            <li className="catalog-row" key={id}>
              <h2><Link to={route}>{title}</Link></h2>
              <p>{summary}</p>
              <div className="catalog-actions">
                {site && (
                  <a href={site} target="_blank" rel="noopener noreferrer" aria-label={`${title} ${siteLabel}`}>
                    {siteLabel} <span aria-hidden="true">↗</span>
                  </a>
                )}
                <a href={github} target="_blank" rel="noopener noreferrer" aria-label={`${title} GitHub 저장소`} title="GitHub 저장소">
                  <GitHubMark />
                </a>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </main>
  )
}
