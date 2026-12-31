# YooJuno.github.io

개인 포트폴리오와 기술 기록을 운영하기 위한 React 기반 정적 웹사이트입니다.

[운영 사이트](https://yoojuno.github.io/) · 이 문서는 사이트의 구현 방식과 설계 시 중점적으로 다룬 내용을 설명합니다.

## 개발 목표

- **서버 없이 운영:** GitHub Pages의 정적 호스팅 환경에서도 SPA의 직접 주소 접근과 링크 공유가 동작하도록 구성합니다.
- **콘텐츠 유지보수 비용 감소:** 글과 이미지를 함께 관리하고, 동일한 프로젝트 정보를 여러 곳에서 수정하지 않도록 합니다.
- **탐색 안정성과 읽기 경험:** 긴 내용을 단계적으로 펼쳐 보여주되, 주소·브라우저 이력·키보드 탐색을 유지합니다.

## 기술 구성

| 영역 | 사용 기술 | 역할 |
| --- | --- | --- |
| 화면 | React 18 · JavaScript / JSX | 페이지·컴포넌트 구성 |
| 빌드 | Vite 7 | 개발 서버, 번들 분리, 정적 파일 생성 |
| 라우팅 | React Router 7 · BrowserRouter | 페이지 이동과 URL 기반 탐색 |
| 콘텐츠 | Markdown · Frontmatter · marked | 파일 기반 글 관리와 HTML 변환 |
| 스타일 | CSS · 미디어 쿼리 | 공통 스타일과 반응형 레이아웃 |
| 검증·배포 | ESLint · GitHub Actions · GitHub Pages | 코드 검사와 정적 사이트 배포 |

방문자 화면은 DB 조회 없이 저장소의 콘텐츠를 빌드해 배포합니다.
블로그는 별도 `/admin/`의 Decap CMS에서도 편집할 수 있습니다. GitHub 로그인은 Cloudflare Worker로 연결하며, OAuth 설정 완료가 필요합니다. 글과 이미지는 계속 Git으로 관리합니다.
`/web-service`의 페이지들은 프로젝트 소개이며, 여기서 각 서비스의 백엔드를 실행하는 것은 아닙니다.

## 구조와 처리 흐름

```text
작성
├─ /admin/의 Decap CMS        → GitHub 인증 → 초안·검토 → dev
├─ portfolio/의 개별 파일      → 소개·경력·프로젝트와 사진
└─ 글별 index.md + 이미지      → 블로그 콘텐츠

빌드 (Vite)
├─ React 앱                   → 라우트별 JavaScript / CSS 청크
├─ 글 메타데이터              → 목록용 가상 모듈
├─ Markdown 본문 + 이미지     → 글별 HTML 청크 + 외부 이미지
├─ 검색용 본문               → 첫 검색 시 로드하는 별도 청크
└─ routeMeta + 글 메타데이터   → 경로별 HTML의 head + sitemap.xml

배포 (GitHub Actions)
└─ dist/ → GitHub Pages → 브라우저에서 React 앱 실행
```

## 핵심 설계와 구현

### 1. 정적 호스팅에서의 라우팅과 메타데이터

GitHub Pages에는 SPA용 서버 리라이트가 없으므로, 클라이언트 라우터만으로는 하위 주소에 직접 접근하는 문제를 해결할 수 없습니다.
빌드에 등록된 경로마다 `index.html`을 생성하고, 해당 경로의 메타데이터를 미리 넣는 방식으로 대응합니다.

- `/portfolio/`, `/blog/<slug>/` 등에 대응하는 HTML 파일을 빌드 결과에 생성합니다.
- `title`, description, Open Graph, canonical과 `sitemap.xml`을 경로별로 구성합니다.
- 정적 페이지 메타데이터는 `routeMeta.js`를 빌드와 런타임에서 공유합니다. 글별 값은 Frontmatter에서 가져옵니다.
- canonical·sitemap은 끝 슬래시가 있는 주소를 사용하고, 런타임 경로 비교에서는 슬래시를 정규화합니다.
- 미리 생성되지 않은 주소는 `404.html` → `sessionStorage` → 루트 페이지 복구 흐름으로 원래 경로·쿼리·해시를 React Router에 전달합니다.

**본문 SSR이나 전체 페이지 SSG는 아닙니다.** 경로별 HTML의 `head`를 사전 생성하며, 실제 본문은 브라우저에서 React로 렌더링합니다.

구현: [빌드 플러그인](vite.config.js), [공통 메타데이터](src/lib/routeMeta.js), [런타임 갱신](src/hooks/useDocumentTitle.js), [404 복구](public/404.html).

### 2. 글과 이미지를 함께 관리하는 콘텐츠 파이프라인

블로그 글은 `src/content/blog/<slug>/index.md`에 두고, 해당 글의 이미지도 같은 폴더 또는 하위 폴더에 둡니다.
본문에서는 `./image.png` 같은 상대 경로를 사용합니다.

- 빌드 플러그인이 글을 읽고 `yaml`로 Frontmatter를, `marked`로 본문을 변환합니다. 브라우저에서 Markdown 파서를 실행하지 않습니다.
- 목록은 메타데이터만 로드하고, 본문 HTML은 선택한 글의 청크에서 가져옵니다. 본문 검색용 데이터는 첫 검색 때 별도로 로드합니다.
- `date`는 원래 작성일, 선택 항목 `updated`는 최종 수정일입니다. 노션에서 이전한 글은 원문의 생성일·마지막 편집일을 사용합니다. 목록은 작성일순으로 정렬하며, 목록과 글 본문 상단에는 작성일만 표시합니다. sitemap은 수정일을 우선 사용합니다. CMS 저장 시 두 날짜를 자동 변경하지 않습니다.
- 분류는 Perception / Reconstruction / Planning / Control / 시스템 통합 / 프로그래밍 / 웹·보안 / 개발 환경·배포 중 하나를 선택합니다. Perception은 환경 인식·위치 및 상태 추정, Reconstruction은 3D 복원과 렌더링, Planning은 경로 계획·행동 결정·복구, Control은 경로 추종·속도 명령 계산을 다룹니다. 여러 계층을 연결하는 플랫폼·SDK·드라이버 통합과 직무 글은 시스템 통합, 언어·자료구조는 프로그래밍에 둡니다.
- 목록의 분류 필터와 검색 조건을 URL에 유지합니다. 분류 링크는 ‘전체’ 다음에 글이 많은 순서로 표시하고 각 분류의 글 수를 함께 보여줍니다. 글 목록을 내려도 상단에서 선택할 수 있으며, 좁은 화면에서는 좌우로 스크롤할 수 있습니다. Nav2처럼 여러 분류에 걸친 시리즈도 글의 주된 주제를 기준으로 분류합니다.
- 분류 목록은 `src/lib/blogCategories.js`에서 공유하고, 글과 관리자 선택 항목이 같은 목록을 사용하는지 검사합니다. 기존 로보틱스 분류 링크는 검색어를 유지한 시스템 통합 목록으로, 그 외 제거한 분류 링크는 전체 목록으로 연결합니다.
- 상대 이미지 경로를 번들된 URL로 변환하고 `loading="lazy"`, `decoding="async"`를 추가합니다.
- 빌드에서 크기를 확인할 수 있는 PNG·JPEG·SVG 이미지에는 `width`·`height`도 넣어 로딩 중 레이아웃 이동을 줄입니다.
- 본문 제목에는 중복을 구분하는 ID를 생성해 특정 절을 직접 링크할 수 있게 합니다.
- 빌드 시 중복 slug를 검사해 HTML 파일이 조용히 덮어써지는 것을 막습니다.

구현: [빌드 시 글 변환](scripts/blogContentPlugin.mjs), [글·검색 데이터 로딩](src/lib/posts.js), [이미지 크기·slug 검사](vite.config.js).

### 3. 데이터 중복을 줄이는 포트폴리오 구성

포트폴리오 내용은 `src/content/portfolio/`에서 관리하고, 컴포넌트는 화면과 탐색 동작만 담당합니다.
프로젝트와 경력은 각각 항목별 폴더의 `index.md`에 정보와 본문을 작성하고, 사진도 같은 폴더의 `images/`에 둡니다.
소개·연락처는 `profile.json`, 학력·기본 정보는 `background.json`, 논문·수상·활동은 `records.json`으로 분리합니다.
Vite의 `import.meta.glob`이 새 항목과 자산을 자동으로 수집하므로 JSX에 등록 목록을 추가할 필요가 없습니다.

프로젝트는 **전체 너비의 단일 목록**으로 표시하고, 시작 시점 내림차순으로 정렬합니다.
시작 시점이 같으면 종료 시점이 최신인 항목을 먼저 표시합니다.
별도의 프로젝트 목차나 대표 프로젝트 데이터를 다시 관리하지 않습니다.
기술 이름을 나열하는 독립 섹션 대신, 경력의 수행 업무와 프로젝트 상세의 구현 방식·기술 태그로 실제 적용 경험을 보여줍니다.

상세 내용은 네이티브 `<details>`·`<summary>`로 구현합니다.
간단한 열기·닫기 상태를 별도 React 상태로 중복 관리하지 않고, 기관·역할 또는 프로젝트 제목을 먼저 읽은 뒤 필요한 내용만 펼칠 수 있도록 했습니다.

연락처·문서·프로필 링크는 소개 영역의 보조 정보로 한 번만 표시합니다.
PC에서는 소개 오른쪽, 모바일에서는 소개 아래에 배치해 하단의 별도 연락 영역과 중복 버튼을 없앴습니다.
별도 카드 배경과 강조 버튼 대신 구분선과 문서 링크를 사용해 소개와 같은 시각적 흐름을 유지합니다.
연락 정보와 자료·프로필 링크를 두 묶음으로 나누고, 자료 링크와 소셜 아이콘은 같은 행에서 정렬합니다. 좁은 화면에서는 자동으로 줄바꿈합니다.
GitHub·YouTube·Notion 링크는 SVG 아이콘으로 표시하고, 접근 가능한 이름과 마우스·키보드 포커스 시 이름 안내를 제공합니다.

Markdown의 업무 제목·기술 태그·자료 링크·사진은 기존 상세 박스와 갤러리 스타일로 렌더링합니다.
경력은 진행 중인 항목을 먼저 표시하고 종료 시점의 최신순으로 정렬합니다. `draft: true`인 항목은 제외합니다.
빌드 시작 시 필수 정보·날짜·중복 ID·상대 자산 경로를 검사해 잘못된 콘텐츠가 배포되는 것을 막습니다.

구현: [수정 안내와 양식](src/content/portfolio/README.md), [콘텐츠 수집](src/lib/portfolio.js), [Markdown 처리](src/lib/portfolioMarkdown.js), [화면 컴포넌트](src/pages/Portfolio.jsx).

### 4. URL과 연결된 탐색, 접근성, 오류 대응

- 포트폴리오의 위치를 `#career`, `#proj-hangang` 같은 URL 해시에 반영합니다. 새로고침과 뒤로가기·앞으로가기에서도 해당 위치를 탐색합니다.
- 숨겨진 상세 영역으로 직접 접근하면 먼저 펼치고, 고정 메뉴를 피한 위치로 스크롤합니다.
- 포트폴리오는 소개·경력·프로젝트 순으로 이어지며, 프로젝트는 제목을 눌러 상세를 펼칩니다.
- 기존 `?section=...` 링크를 유지하며, ID는 CSS 선택자 문자열 대신 `getElementById`로 조회해 잘못된 해시가 선택자 예외로 이어지지 않도록 합니다.
- 제거한 기술 역량 영역의 기존 `#skills`·`?section=skills` 링크는 프로젝트 목록으로 연결합니다.
- 기존 `#contact`·`?section=contact` 링크는 소개 영역의 연락·자료 영역으로 연결합니다.
- 유틸리티 갤러리와 사이트의 [이미지 확대 화면](src/components/ScreenLightbox.jsx)에서 좌우 버튼·방향키·가로 쓸기로 사진을 넘깁니다. 포트폴리오는 같은 프로젝트 안에서, 블로그는 같은 글 안에서 이동합니다. 모바일에서 원본 크기를 선택하면 손가락으로 사진 안을 이동할 수 있습니다. Escape로 닫으면 처음 연 위치로 돌아갑니다.
- 공통 메뉴는 펼침 버튼으로 조작하고 `aria-expanded`를 실제 표시 상태와 맞춥니다. Escape·바깥 클릭·포커스 이탈로 닫으며, 메뉴의 링크·버튼은 높이 44px 이상을 확보합니다.
- 본문 건너뛰기는 각 페이지의 단일 `main`으로 포커스를 옮깁니다. 현재 위치의 `aria-current`, 키보드 포커스 표시와 `prefers-reduced-motion` 대응도 적용합니다.
- 라우트 영역에 오류 경계를 두어 페이지 렌더링 오류가 전체 탐색 메뉴·푸터까지 제거하지 않도록 합니다. 다른 경로로 이동하면 경계를 다시 마운트합니다.
- 페이지 모듈 로딩 실패 시 탭에서 같은 배포 버전의 자동 새로고침을 한 번만 시도합니다. 반복 실패·오프라인·저장소 접근 제한 시에는 자동 재시도를 멈추며, 오류 화면의 새로고침 버튼으로 직접 재시도할 수 있습니다.

구현: [탐색·이미지 확대](src/pages/Portfolio.jsx), [라우팅·메뉴](src/App.jsx), [메뉴 스타일](src/styles/components/navigation.css), [로딩 복구](src/lib/pageLoadRecovery.js), [오류 경계](src/components/ErrorBoundary.jsx), [모션 처리](src/hooks/useReveal.js).

### 5. 초기 로딩과 이미지 표시

홈은 즉시 로드하고, 포트폴리오·블로그·웹서비스·유틸리티 페이지는 `React.lazy`와 `Suspense`로 분리했습니다.
글 목록에서도 모든 본문을 내려받지 않도록 목록·개별 글·본문 검색 데이터를 분리했습니다. 글을 다시 열 때는 이미 로드한 결과를 재사용합니다.

본문 이미지에는 지연 로딩을 적용하고, 블로그의 확인 가능한 이미지 크기는 빌드에서 계산합니다.
블로그 이미지는 인라인 데이터 대신 외부 자산으로 제공해 글 청크의 크기를 줄이고 브라우저 캐시를 활용합니다.

구현: [라우트 분리](src/App.jsx), [글별 로딩](src/lib/posts.js), [본문·이미지 변환](scripts/blogContentPlugin.mjs).

### 6. 검증을 통과한 빌드만 배포

`main` 푸시 또는 수동 워크플로 실행 시 아래 순서로 배포합니다.

```text
Node 20 → npm ci → ESLint → 글·이미지 경로 검사 → Vite build → dist 아티팩트 업로드 → Pages 배포
```

- 잠금 파일 기반으로 의존성을 설치하고, 린트·빌드 실패 시 배포 단계로 넘어가지 않습니다.
- ESLint로 미정의 JSX 컴포넌트 참조와 React Hooks 규칙 등을 검사합니다.
- Pages 배포는 GitHub Actions 워크플로로 관리하며, 같은 배포 그룹의 중복 실행은 취소합니다.
- 개발은 `dev`에서 작업 브랜치를 만들어 진행합니다. `main` 병합 전에는 린트·빌드와 관련 화면의 직접 접근·메뉴 이동·오류 복구를 확인한 뒤 `dev`와 `main`에 순서대로 병합합니다. `main` 반영이 공개 사이트 배포로 이어집니다.
- CMS 발행은 초안 브랜치에서 `dev`로 통합합니다. 블로그 콘텐츠만 변경되었을 때 추가 워크플로가 검사 후 `main`으로 통합하고 배포를 실행합니다. 다른 코드가 남아 있으면 자동 병합하지 않습니다.

도구가 자동으로 추가하는 커밋·PR 귀속 문구는 [저장소 설정](.claude/settings.json)에서 비활성화합니다.
기존 커밋 이력이나 실제 작성자 정보는 변경하지 않습니다. [설정 기준](https://code.claude.com/docs/en/settings-reference#attribution).

구현: [ESLint 설정](eslint.config.js), [배포 워크플로](.github/workflows/deploy.yml).

## 로컬 개발

Node 버전은 `.nvmrc`의 20을 기준으로 합니다. `package.json`의 허용 범위는 `^20.19.0 || >=22.12.0`입니다.

```bash
nvm use
npm ci
npm run dev
```

`nvm`을 사용하지 않는다면 호환되는 Node 버전을 직접 설치한 뒤 `npm ci`부터 실행합니다.

| 명령 | 용도 |
| --- | --- |
| `npm run lint` | 코드 정적 검사 |
| `npm run build` | 배포 파일을 `dist/`에 생성 |
| `npm run preview` | 빌드 결과를 로컬에서 확인 |
| `npm run cms:proxy` | 로컬 관리자용 파일 편집 서버 실행 |
| `npm run blog:backup` | 글·이미지 압축 백업과 SHA-256 manifest 생성 |
| `npm run blog:check` | 글 메타데이터·주소·이미지 경로 검사 |
| `npm run utilities:check` | 유틸리티 목적·라우트·지원 환경·화면 크기·이미지 검사 |

GitHub 저장소의 **Settings → Pages → Source**는 **GitHub Actions**로 설정합니다.

## 수정 지점

| 변경 대상 | 위치·규칙 |
| --- | --- |
| 소개·연락처·문서·프로필 링크 | `src/content/portfolio/profile.json` |
| 경력·인턴·교육·연구와 사진 | `src/content/portfolio/careers/<기관>/index.md`와 같은 폴더의 `images/` |
| 논문·수상·활동 / 학력·기본 정보 | `src/content/portfolio/records.json` / `src/content/portfolio/background.json` |
| 프로젝트 정보·상세·이미지·외부 링크 | `src/content/portfolio/projects/<프로젝트>/index.md`와 같은 폴더의 `images/` |
| 새 프로젝트·경력 양식 | `src/content/portfolio/templates/` — 해당 양식을 새 항목 폴더의 `index.md`로 복사 |
| 블로그 글·이미지 | `/admin/` 또는 `src/content/blog/<slug>/index.md`와 같은 글 폴더. `slug`는 폴더 이름과 같게 유지 |
| 관리자 컬렉션·로그인 연결 | `public/admin/config.yml`, `public/admin/settings.json`, `infrastructure/cms-auth/` |
| 웹서비스 소개·기능·API·GitHub 링크 | `src/content/webservices/<서비스>.json` |
| 웹서비스 실행 화면 | `public/content/images/webservices/<서비스>/`. 캡처 환경과 예시 데이터 여부를 JSON의 `caption`에 기록 |
| 유틸리티 목적·기능·지원 OS·자동 배포·소스 | `src/content/utilities/<프로그램>.json` |
| 유틸리티 실행 화면 | `public/content/images/utilities/<프로그램>/`. 원본 화면과 예시 데이터를 구분하고 필요한 출처·이용 조건을 보존 |
| 새 페이지·메타데이터 | `src/App.jsx`의 라우트와 `src/lib/routeMeta.js`의 메타데이터를 함께 추가 |
| 스타일 | `src/styles/`의 공통·페이지별 CSS |
| 고정 URL로 제공할 파일 | `public/`. 빌드 시 파일명·경로를 유지해 복사 |

자세한 작성법은 [포트폴리오 수정 안내](src/content/portfolio/README.md)를 참고하세요.
블로그는 [글 작성 규칙](src/content/blog/README.md), 관리자 연결·발행·백업은 [CMS 안내](docs/blog-cms.md)를 참고하세요.
웹서비스 상세 페이지는 공통 컴포넌트를 사용합니다. 내용·화면 추가는 [웹서비스 수정 안내](src/content/webservices/README.md)를 참고하세요.
웹서비스와 유틸리티 목록은 같은 행 레이아웃을 사용합니다. 이름을 누르면 상세로 이동하며, 각 목록에 바로가기 링크를 표시합니다. 웹서비스 목록에는 공개 여부를 함께 표시합니다. 유틸리티 상세에서는 큰 화면 갤러리·만든 목적·입력/조작/출력별 사용 예시·구현·OS별 지원 범위를 설명합니다. 이미지 확대는 웹서비스와 공통 컴포넌트로 처리하며, 자동 배포·검토 기록은 접어서 표시합니다. REST 서버가 없는 도구에 가상 API를 붙이지 않습니다. [유틸리티 수정 안내](src/content/utilities/README.md)를 참고하세요.
`src`의 글·프로젝트·경력 이미지처럼 콘텐츠에서 참조하는 자산은 Vite가 처리합니다. 기존 이력서·논문 PDF 등 고정 URL을 유지할 파일은 `public`에서 제공합니다.
따라서 모든 콘텐츠를 한쪽에 몰아넣기보다 **참조 방식과 배포 경로**를 기준으로 구분합니다.

## 현재 범위와 한계

- 관리자 GitHub 로그인은 OAuth 앱·Worker 시크릿 설정이 필요합니다. 공개 저장소의 초안 브랜치는 비공개 저장 공간이 아닙니다.
- Markdown HTML은 저장소 작성자를 신뢰하는 전제입니다. 별도 HTML 정화(sanitization)는 없으므로 외부 사용자 입력을 그대로 렌더링하는 용도로 사용하지 않습니다.
- CI 검증 범위는 린트·글과 이미지 경로·유틸리티 콘텐츠 검사·빌드입니다. 저장소에 상시 실행되는 단위·E2E 테스트나 성능 점수 기준은 아직 구성하지 않았습니다.
