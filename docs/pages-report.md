# Pages & SEO Verification Report (`naerilsu`)

- **Production Base URL**: `https://naerilsu.vercel.app`
- **GenRank Snapshot Week**: `2026-12-20` (`run_id`: `28667522-4104-43ce-851a-42b1b7158589`, `28` car questions, `155` AI answers, `30` manufacturer-verified vehicles)
- **Total Sitemap URLs (`/sitemap.xml`)**: `64` indexable pages (`/` + `/tower` + `/parking/230` + `/parking/250` + `/parking/260` + `/method` + `30` `/cars/[slug]` + `28` `/questions/[slug]`)
- **Non-indexed utility route**: `/note` (`robots: { index: false, follow: true }` + `Disallow: /note` in `/robots.txt`)

## Per-Page Unique Metadata & Open Graph Evidence

| Route | `<title>` Pattern | `<meta name="description">` | `og:image` (`1200×630` PNG) | Structured Data |
|---|---|---|---|---|
| `/` | `내릴 수는 있어요? — AI 추천 차, 우리 아파트 230cm 칸에서 문 열어보기` | 230cm 주차칸·문 열림·카시트·시승 쪽지 요약 | `/api/og?type=home` | `Dataset` JSON-LD |
| `/cars/[slug]` (`30` SSG) | `{차명}, 230cm 칸에서 문이 {N}cm 열릴까 \| 내릴 수는 있어요?` | 차종별 전폭·230cm 간격·카시트·기계식 기준 | `/api/og?type=car&slug={slug}` | `BreadcrumbList` JSON-LD |
| `/questions/[slug]` (`28` SSG) | `“{질문}” 추천 차, 230cm 칸에서 내릴 수 있을까 \| 내릴 수는 있어요?` | 질문별 추천 차 수·230cm 하차 비교 | `/api/og?type=question&slug={slug}` | `BreadcrumbList` JSON-LD |
| `/parking/[preset]` (`3` SSG) | `{230\|250\|260}cm ... 주차칸, AI 추천 차 문이 몇 cm 열릴까` | 2019년 주차장법 개정 전·후 구획별 비교 | `/api/og?type=parking&preset={preset}` | `BreadcrumbList` JSON-LD |
| `/tower` (`1` Static) | `기계식 주차장 전수 검증 — “주차 편하다”는 AI 추천 차, 1,550mm·1,850kg 넘을까` | 155건 중 17/22 전수 검증 결과 | `/api/og?type=tower` | `BreadcrumbList` JSON-LD |
| `/method` (`1` Static) | `계산 기준·출처·가정 \| 내릴 수는 있어요?` | 산식·사이즈코리아·싸이벡스·주차장법·API 구조 | Default OG | — |

## GenRank.com API Connection & Freshness Architecture

- **Server-Only Key**: `GENRANK_API_KEY` is read exclusively in `src/lib/genrank.ts` (`import "server-only"`) and `scripts/sync-week.mjs` (GitHub Actions secret). Never exposed to client bundles.
- **Weekly Sync**: `.github/workflows/week.yml` checks `GET /api/v2/runs?language=ko` every Monday, skips if `week_start` is unchanged, fetches `/categories/products-vehicles/rankings` and 28 bulk `/questions/results` with `429 Retry-After` exponential backoff, validates row counts, and commits `src/data/genrank-snapshot.json`.
- **Live Freshness Verification**: `GET /api/freshness` compares live `/runs?language=ko` against `SNAPSHOT.week_start` with 15-minute server caching (`s-maxage=900`).
- **Inline Attribution**: Every AI quote and car/question row links directly to `https://www.genrank.com/ko-kr/questions/{slug}` or `https://www.genrank.com/ko-kr/categories/products-vehicles` alongside `week_start` (`2026-12-20`).
