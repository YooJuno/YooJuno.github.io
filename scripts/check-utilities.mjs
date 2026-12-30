import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ROUTE_META } from '../src/lib/routeMeta.js'

export function validateUtilities(root) {
  const directory = path.join(root, 'src/content/utilities')
  const imagesRoot = path.resolve(root, 'public/content/images')
  const ids = new Set()
  let screens = 0
  let examples = 0
  for (const filename of fs.readdirSync(directory).filter(name => name.endsWith('.json'))) {
    const entry = JSON.parse(fs.readFileSync(path.join(directory, filename), 'utf8'))
    const check = (valid, message) => {
      if (!valid) throw new Error(`${filename}: ${message}`)
    }
    for (const field of ['id', 'title', 'summary', 'purpose', 'github', 'revision', 'distributionNote']) {
      check(typeof entry[field] === 'string' && entry[field].trim(), `${field} 값을 확인하세요.`)
    }
    check(entry.buildUrl || entry.installUrl, '빌드 파일 또는 소스 설치 안내 주소를 입력하세요.')
    check(entry.id === filename.slice(0, -5) && !ids.has(entry.id), '파일 이름과 ID 또는 중복 ID를 확인하세요.')
    ids.add(entry.id)
    check(entry.route === `/utilities/${entry.id}` && ROUTE_META[entry.route], '라우트와 메타데이터를 확인하세요.')
    check(entry.summary.length <= 110, '요약은 110자 이내로 작성하세요.')
    check(/^[a-f0-9]{40}$/.test(entry.revision), '확인한 전체 커밋 SHA를 입력하세요.')
    check(['published', 'local'].includes(entry.sourceState), '소스 공개 상태를 확인하세요.')
    if (entry.sourceState === 'local') {
      check(/^[a-f0-9]{64}$/.test(entry.sourceSnapshot), '로컬 작업본의 SHA-256을 입력하세요.')
      check(typeof entry.sourceNote === 'string' && entry.sourceNote.trim(), '로컬 작업본의 검토 범위를 설명하세요.')
    }
    check(Array.isArray(entry.platforms) && entry.platforms.length, '지원 환경을 입력하세요.')
    for (const field of ['tech', 'overview', 'screens', 'features', 'architecture', 'decisions', 'limitations', 'sources', 'compatibility']) {
      check(Array.isArray(entry[field]) && entry[field].length, `${field} 항목을 입력하세요.`)
    }
    if (entry.examples !== undefined) {
      check(Array.isArray(entry.examples) && entry.examples.length, 'examples 항목을 입력하세요.')
      check(entry.examples.length <= 3, '사용 예시는 핵심 작업 3개 이내로 작성하세요.')
      const exampleTitles = new Set()
      for (const example of entry.examples) {
        for (const field of ['title', 'input', 'result', 'note']) {
          check(typeof example[field] === 'string' && example[field].trim(), `사용 예시의 ${field} 값을 입력하세요.`)
        }
        check(!exampleTitles.has(example.title), '사용 예시 제목이 중복되었습니다.')
        exampleTitles.add(example.title)
        check(Array.isArray(example.steps) && example.steps.length > 0 && example.steps.length <= 5, '사용 예시의 조작 순서는 1–5단계로 작성하세요.')
        check(example.steps.every(step => typeof step === 'string' && step.trim()), '사용 예시의 조작 설명을 입력하세요.')
      }
      examples += entry.examples.length
    }
    if (entry.analysis !== undefined) {
      check(Array.isArray(entry.analysis) && entry.analysis.length, '분석 기능을 하나 이상 입력하세요.')
      const sectionIds = new Set()
      for (const section of entry.analysis) {
        check(section && typeof section.id === 'string' && /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(section.id)
          && !sectionIds.has(section.id), '분석 기능의 주소 또는 중복 ID를 확인하세요.')
        sectionIds.add(section.id)
        for (const field of ['title', 'description']) {
          check(typeof section[field] === 'string' && section[field].trim(), `분석 기능의 ${field} 값을 입력하세요.`)
        }
        check(section.note === undefined || (typeof section.note === 'string' && section.note.trim()), '분석 기능의 참고 내용을 확인하세요.')
        if (section.table !== undefined) {
          const { caption, columns, rows } = section.table
          check(typeof caption === 'string' && caption.trim(), '분석 표에 평가 범위를 표시하세요.')
          check(typeof section.finding === 'string' && section.finding.trim(), '분석 표의 결과를 확인하세요.')
          check(section.report === undefined || /^docs\/experiments\/[a-z0-9-]+\.json$/.test(section.report), '실험 결과 파일 경로를 확인하세요.')
          check(Array.isArray(columns) && columns.length > 1 && columns.every(name => typeof name === 'string' && name.trim())
            && new Set(columns).size === columns.length, '분석 표의 열 제목을 확인하세요.')
          check(Array.isArray(rows) && rows.length && rows.every(row => Array.isArray(row) && row.length === columns.length
            && typeof row[0] === 'string' && row[0].trim() && row.slice(1).every(Number.isFinite))
            && new Set(rows.map(row => row[0])).size === rows.length, '분석 표의 행 제목과 수치를 확인하세요.')
        }
        if (section.table && section.items === undefined) continue
        check(Array.isArray(section.items) && section.items.length, '분석 기능의 세부 항목을 하나 이상 입력하세요.')
        const names = new Set()
        for (const item of section.items) {
          check(item && typeof item.name === 'string' && item.name.trim() && !names.has(item.name.trim()), '분석 기능의 세부 항목 이름 또는 중복을 확인하세요.')
          names.add(item.name.trim())
          check(typeof item.description === 'string' && item.description.trim(), '분석 기능의 세부 항목 설명을 입력하세요.')
          check(item.url === undefined || (typeof item.url === 'string' && item.url.startsWith('https://') && URL.canParse(item.url)), '분석 기능의 세부 항목 링크는 실제 HTTPS 주소여야 합니다.')
        }
      }
    }
    if (entry.readings !== undefined) {
      check(Array.isArray(entry.readings), '관련 글은 title·slug 목록으로 입력하세요.')
      const readingSlugs = new Set()
      for (const reading of entry.readings) {
        check(typeof reading.title === 'string' && reading.title.trim(), '관련 글의 제목을 입력하세요.')
        check(typeof reading.slug === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(reading.slug)
          && !readingSlugs.has(reading.slug), '관련 글의 주소 또는 중복을 확인하세요.')
        readingSlugs.add(reading.slug)
        check(fs.existsSync(path.join(root, 'src/content/blog', reading.slug, 'index.md')), `관련 글이 없습니다: ${reading.slug}`)
      }
    }
    for (const target of entry.compatibility) {
      for (const field of ['environment', 'format', 'note']) {
        check(typeof target[field] === 'string' && target[field].trim(), `지원 환경의 ${field} 값을 입력하세요.`)
      }
    }
    for (const field of ['github', 'site', 'downloadUrl', 'buildUrl', 'installUrl']) {
      if (entry[field]) check(new URL(entry[field]).protocol === 'https:', `${field}는 실제 HTTPS 주소여야 합니다.`)
    }
    const screenIds = new Set()
    for (const screen of entry.screens) {
      check(screen.id && !screenIds.has(screen.id), '중복 화면 ID를 확인하세요.')
      screenIds.add(screen.id)
      check(screen.title && screen.alt && screen.caption && Array.isArray(screen.annotations), '화면 제목·대체 텍스트·출처 설명을 확인하세요.')
      check(screen.image.startsWith('/content/images/'), '화면 이미지는 public/content/images 안에서 관리하세요.')
      const imagePath = path.resolve(root, 'public', `.${screen.image}`)
      check(imagePath.startsWith(imagesRoot + path.sep), '이미지 경로 범위를 확인하세요.')
      check(fs.existsSync(imagePath), `이미지가 없습니다: ${screen.image}`)
      const bytes = fs.readFileSync(imagePath)
      check(bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a', '화면 캡처는 PNG로 저장하세요.')
      check(bytes.readUInt32BE(16) === screen.width && bytes.readUInt32BE(20) === screen.height, `이미지 원본 크기를 확인하세요: ${screen.image}`)
      if (screen.comparison) {
        const { image, width, height, viewBox, models } = screen.comparison
        const source = path.resolve(root, 'public', '.' + image)
        check(image.startsWith('/content/images/') && fs.existsSync(source) && fs.realpathSync(source).startsWith(imagesRoot + path.sep),
          '비교할 원본 영상의 경로를 확인하세요.')
        const bounds = viewBox.split(' ').map(Number)
        const [x, y, w, h] = bounds
        check(bounds.length === 4 && bounds.every(Number.isFinite) && x >= 0 && y >= 0 && w > 0 && h > 0
          && x + w <= width && y + h <= height, '비교할 영상 영역을 확인하세요.')
        check(models.length === 2 && models.every(model => model.label && Array.isArray(model.boxes)), '비교할 두 모델이 필요합니다.')
        for (const { boxes } of models) {
          check(boxes.every(box => Number.isInteger(box.id) && typeof box.paired === 'boolean'
            && box.corners.length === 8 && box.corners.every(point => point.length === 2 && point.every(Number.isFinite))),
          '비교에 사용할 3D 박스와 투영 좌표를 확인하세요.')
        }
      }
      if (screen.animation !== undefined) {
        check(typeof screen.animation === 'string' && /^\/content\/images\/[^%?#\\]+\.gif$/.test(screen.animation), '시연 영상은 public/content/images 안의 GIF를 사용하세요.')
        const animationPath = path.resolve(root, 'public', `.${screen.animation}`)
        check(animationPath.startsWith(imagesRoot + path.sep), 'GIF 경로 범위를 확인하세요.')
        check(fs.existsSync(animationPath) && fs.statSync(animationPath).isFile(), `GIF 파일이 없습니다: ${screen.animation}`)
        check(fs.realpathSync(animationPath).startsWith(fs.realpathSync(imagesRoot) + path.sep), 'GIF 경로 범위를 확인하세요.')
        const signature = fs.readFileSync(animationPath).subarray(0, 6).toString('latin1')
        check(signature === 'GIF87a' || signature === 'GIF89a', `GIF 파일 형식을 확인하세요: ${screen.animation}`)
      }
      if (screen.source !== undefined) {
        const { label, url } = screen.source ?? {}
        check(typeof label === 'string' && label.trim() && typeof url === 'string' && url.startsWith('https://') && URL.canParse(url),
          '화면 출처의 이름과 HTTPS 주소를 확인하세요.')
      }
      screens += 1
    }
  }
  return { entries: ids.size, screens, examples }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const result = validateUtilities(fileURLToPath(new URL('../', import.meta.url)))
  console.log(`유틸리티 ${result.entries}개·화면 ${result.screens}개·사용 예시 ${result.examples}개: 목적·주소·이미지·지원 환경 확인 완료`)
}
