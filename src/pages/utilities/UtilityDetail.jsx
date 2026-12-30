import { lazy, Suspense, useEffect } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { getUtility, utilities } from '../../lib/utilities'
import useDocumentTitle from '../../hooks/useDocumentTitle'
import GitHubMark from '../../components/GitHubMark'
import UtilityGallery from './UtilityGallery'
import NotFound from '../NotFound'
import '../../styles/pages/webservice.css'
import '../../styles/pages/utilities.css'

const MobiusPipeline = lazy(() => import('./MobiusPipeline'))

function AnalysisSection({ section, utility }) {
  return (
    <section className="utility-section utility-analysis" id={section.id} aria-labelledby={`analysis-${section.id}-heading`}>
      <div className="utility-analysis-heading">
        <h2 id={`analysis-${section.id}-heading`} tabIndex={-1}>{section.title}</h2>
      </div>
      <div className="utility-section-body">
        <p>{section.description}</p>
        {section.table && (
          <table className="utility-analysis-table">
            <caption>{section.table.caption}</caption>
            <thead><tr>{section.table.columns.map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>
              {section.table.rows.map(([model, ...values]) => (
                <tr key={model}>
                  <th scope="row">{model}</th>
                  {values.map((value, i) => <td key={section.table.columns[i + 1]}>{value.toLocaleString('ko-KR')}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {section.finding && <p>{section.finding}</p>}
        {section.report && (
          <a className="utility-report" href={`${utility.github}/blob/${utility.revision}/${section.report}`} target="_blank" rel="noopener noreferrer">장면별 평가 데이터 ↗</a>
        )}
        {section.items && <dl className="utility-analysis-list">
          {section.items.map(item => (
            <div key={item.name}>
              <dt>{item.url ? <a href={item.url} target="_blank" rel="noopener noreferrer">{item.name} <span aria-hidden="true">↗</span></a> : item.name}</dt>
              <dd>{item.description}</dd>
            </div>
          ))}
        </dl>}
        {section.note && <p className="utility-analysis-note">{section.note}</p>}
      </div>
    </section>
  )
}

function UtilityArticle({ utility }) {
  const location = useLocation()
  const index = utilities.indexOf(utility)
  const previous = utilities[index - 1]
  const next = utilities[index + 1]
  const localSource = utility.sourceState === 'local'
  const hasPipeline = utility.id === 'mobius'
  const linkedScreen = utility.screens.findIndex(screen => location.hash === '#' + screen.id)
  const analysis = utility.analysis ?? []
  const [frameComparison, ...benchmarks] = analysis
  const examples = utility.examples ?? []
  useDocumentTitle()

  useEffect(() => {
    if (!location.hash) return
    let id
    try { id = decodeURIComponent(location.hash.slice(1)) } catch { return }
    const target = document.getElementById(id)
    if (target?.closest('.utility-detail')) {
      if (target.matches('details')) target.open = true
      if (target.matches('.utility-section')) target.querySelector('h2[tabindex]')?.focus({ preventScroll: true })
      target.scrollIntoView({ behavior: 'instant', block: 'start' })
    }
  }, [location.hash, location.key])

  const implementation = (
    <section className="utility-section" aria-labelledby="architecture-heading">
      <h2 id="architecture-heading">{hasPipeline ? '실험 조건' : '구현'}</h2>
      <div className="utility-section-body">
        <div className="utility-overview">{utility.overview.map(paragraph => <p key={paragraph}>{paragraph}</p>)}</div>
        <dl className="utility-architecture">{utility.architecture.map(node => <div key={node.label}><dt>{node.label}</dt><dd>{node.detail}</dd></div>)}</dl>
        {utility.architectureNote && <p>{utility.architectureNote}</p>}
        <div className="utility-decisions">{utility.decisions.map(decision => <article key={decision.title}><h3>{decision.title}</h3><p>{decision.description}</p></article>)}</div>
        {utility.api?.length > 0 && <details className="utility-disclosure" id="api"><summary>{utility.apiTitle || '인터페이스'}</summary><p>{utility.apiNote}</p><dl className="utility-api">{utility.api.map(endpoint => <div key={`${endpoint.method}-${endpoint.path}`}><dt><span>{endpoint.method}</span><code>{endpoint.path}</code></dt><dd><strong>{endpoint.description}</strong><p>입력: {endpoint.request}</p><p>출력: {endpoint.response}</p><p>{endpoint.access}</p></dd></div>)}</dl></details>}
      </div>
    </section>
  )

  const usage = examples.length > 0 && (
    <section className="utility-section" id="examples" aria-labelledby="examples-heading">
      <h2 id="examples-heading" tabIndex={-1}>{hasPipeline ? '사용 방법' : '사용 예시'}</h2>
      <div className="utility-section-body utility-examples">
        {examples.map(example => {
          const Example = hasPipeline ? 'details' : 'article'
          return (
            <Example className="utility-example" key={example.title}>
              {hasPipeline ? <summary>{example.title}</summary> : <h3>{example.title}</h3>}
              <p className="utility-example-input">{!hasPipeline && <strong>입력</strong>}{example.input}</p>
              <ol>{example.steps.map(step => <li key={step}>{step}</li>)}</ol>
              <p className="utility-example-result">{!hasPipeline && <strong>출력·동작</strong>}{example.result}</p>
              <p className="utility-example-note">{example.note}</p>
            </Example>
          )
        })}
      </div>
    </section>
  )

  return (
    <main className="section utility-detail" id="main-content" tabIndex={-1}>
      <div className="container">
        <Link to="/utilities" className="utility-back">← 유틸리티 목록</Link>
        <header className="utility-header">
          <h1>{utility.title}</h1>
          <p className="utility-summary">{utility.summary}{hasPipeline && <><br />{utility.purpose}</>}</p>
          <div className="utility-header-actions">
            {utility.site && <a className="btn primary" href={utility.site} target="_blank" rel="noopener noreferrer">웹에서 사용 ↗</a>}
            {utility.downloadUrl && <a className={`btn${utility.site ? '' : ' primary'}`} href={utility.downloadUrl} target="_blank" rel="noopener noreferrer">다운로드 ↗</a>}
            {!utility.downloadUrl && (utility.installUrl
              ? <a className="btn primary" href={utility.installUrl} target="_blank" rel="noopener noreferrer">설치 방법 ↗</a>
              : <a className="btn primary" href={utility.buildUrl} target="_blank" rel="noopener noreferrer" aria-describedby="utility-build-note">빌드 파일 ↗</a>)}
            <a className="utility-repository" href={utility.github} target="_blank" rel="noopener noreferrer"><GitHubMark /> GitHub <span aria-hidden="true">↗</span></a>
          </div>
          {!utility.downloadUrl && !utility.installUrl && <p className="utility-build-note" id="utility-build-note">GitHub Actions의 Artifacts에서 제공합니다. 다운로드에는 GitHub 로그인이 필요합니다.</p>}
          <dl className="utility-facts"><div><dt>지원 환경</dt><dd>{utility.platforms.join(' · ')}</dd></div><div><dt>기술</dt><dd>{utility.tech.join(' · ')}</dd></div></dl>
        </header>

        <UtilityGallery key={linkedScreen} screens={utility.screens} initialIndex={Math.max(0, linkedScreen)} />

        {!hasPipeline && (
          <section className="utility-section utility-purpose" aria-labelledby="purpose-heading">
            <h2 id="purpose-heading">만든 목적</h2>
            <div className="utility-section-body"><p>{utility.purpose}</p></div>
          </section>
        )}

        {hasPipeline && frameComparison && <AnalysisSection section={frameComparison} utility={utility} />}

        {hasPipeline && (
          <section className="utility-section utility-pipeline" id="pipeline" aria-labelledby="pipeline-heading">
            <h2 id="pipeline-heading" tabIndex={-1}>인지 파이프라인</h2>
            <Suspense fallback={<p role="status">추론 사례를 불러오는 중…</p>}>
              <MobiusPipeline />
            </Suspense>
          </section>
        )}

        {!hasPipeline && usage}

        {(hasPipeline ? benchmarks : analysis).map(section => <AnalysisSection key={section.id} section={section} utility={utility} />)}

        {hasPipeline && implementation}
        {hasPipeline && usage}

        <section className="utility-section" aria-labelledby="features-heading">
          <h2 id="features-heading">주요 기능</h2>
          <dl className="utility-feature-list">{utility.features.map(feature => <div key={feature.title}><dt>{feature.title}</dt><dd>{feature.description}</dd></div>)}</dl>
        </section>

        {!hasPipeline && implementation}

        <section className="utility-section" id="installation" aria-labelledby="distribution-heading">
          <h2 id="distribution-heading" tabIndex={-1}>지원 환경</h2>
          <div className="utility-section-body">
            <table className="utility-compatibility"><caption className="visually-hidden">{utility.title} 플랫폼별 실행 형식과 지원 범위</caption><thead><tr><th scope="col">환경</th><th scope="col">형식</th><th scope="col">지원 범위</th></tr></thead><tbody>{utility.compatibility.map(target => <tr key={target.environment}><th scope="row">{target.environment}</th><td>{target.format}</td><td>{target.note}</td></tr>)}</tbody></table>
            <ul className="utility-limitations">{utility.limitations.map(limitation => <li key={limitation}>{limitation}</li>)}</ul>
            {utility.buildUrl
              ? <details className="utility-disclosure"><summary>자동 빌드·배포</summary><p>{utility.distributionNote}</p><a href={utility.buildUrl} target="_blank" rel="noopener noreferrer">GitHub Actions 확인 ↗</a></details>
              : <p>{utility.distributionNote}</p>}
          </div>
        </section>

        {utility.readings?.length > 0 && (
          <section className="utility-section" aria-labelledby="readings-heading">
            <h2 id="readings-heading">관련 글</h2>
            <div className="utility-section-body utility-source-links">
              {utility.readings.map(reading => <Link key={reading.slug} to={`/blog/${reading.slug}/`}>{reading.title} <span aria-hidden="true">→</span></Link>)}
            </div>
          </section>
        )}

        <section className="utility-section utility-references" aria-labelledby="source-heading">
          <h2 id="source-heading">소스 코드</h2>
          <div className="utility-section-body">
            <div className="utility-source-links">{utility.sources.map(source => localSource
              ? <span className="service-source-pending" key={source.path} title={source.path}>{source.label}<small>로컬</small></span>
              : <a key={source.path} href={`${utility.github}/blob/${utility.revision}/${source.path}`} target="_blank" rel="noopener noreferrer" title={source.path}>{source.label} <span aria-hidden="true">↗</span></a>)}</div>
            <details className="utility-disclosure"><summary>검토 기준·화면 출처</summary><p><time dateTime={utility.reviewedAt}>{utility.inspectedAt}</time> 검토 · {localSource
              ? <>로컬 작업본 · 기준 HEAD <code>{utility.revision.slice(0, 7)}</code></>
              : <>기준 커밋 <a href={`${utility.github}/commit/${utility.revision}`} target="_blank" rel="noopener noreferrer"><code>{utility.revision.slice(0, 7)}</code> ↗</a></>}</p>{utility.sourceNote && <p>{utility.sourceNote}</p>}{!hasPipeline && <p>화면의 예시 데이터·원본 출처는 각 이미지 설명에 표시했습니다. 소스의 기능과 공개 배포본은 버전에 따라 다를 수 있습니다.</p>}</details>
          </div>
        </section>

        <nav className="utility-pagination" aria-label="다른 유틸리티">
          {previous && <Link to={previous.route} className="utility-previous"><span>← 이전 프로그램</span><strong>{previous.title}</strong></Link>}
          {next && <Link to={next.route} className="utility-next"><span>다음 프로그램 →</span><strong>{next.title}</strong></Link>}
        </nav>
      </div>
    </main>
  )
}

export default function UtilityDetail() {
  const { slug } = useParams()
  const utility = getUtility(slug)
  return utility ? <UtilityArticle key={utility.id} utility={utility} /> : <NotFound />
}
