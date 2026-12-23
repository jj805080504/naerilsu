import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "@/styles/tokens.css";
import "@/styles/responsive.css";
import { genrankCategoryUrl, SITE_URL, SNAPSHOT } from "@/lib/data";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "내릴 수는 있어요? — AI 추천 차, 우리 아파트 230cm 칸에서 문 열어보기",
    template: "%s | 내릴 수는 있어요?",
  },
  description:
    "AI가 추천한 자동차를 우리 아파트 230cm 주차칸에 세우고 손으로 문을 열어봅니다. 옆 차에 닿는 cm, 카시트 하차 가능 여부, 시승 확인 쪽지까지 한 번에 확인하세요.",
  openGraph: {
    type: "website",
    locale: "ko_KR",
    siteName: "내릴 수는 있어요?",
    title: "내릴 수는 있어요? — AI 추천 차, 230cm 칸에서 문 열어보기",
    description:
      "테슬라 모델 Y를 230cm 구축 주차칸 쏘렌토 옆에 세우면 틈은 39cm. 바구니 카시트(44cm)를 들고 내릴 수 있을까요?",
    images: [{ url: "/api/og?type=home", width: 1200, height: 630, alt: "내릴 수는 있어요? 230cm 주차칸 문 열림 시뮬레이션" }],
  },
  twitter: {
    card: "summary_large_image",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#f5f3ec",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <header className="site-header">
          <div className="site-header-inner">
            <Link href="/" className="brand-mark">
              <span className="brand-stripe" aria-hidden="true" />
              <span>내릴 수는 있어요?</span>
            </Link>
            <nav className="site-nav" aria-label="주요 메뉴">
              <Link href="/">문 열기</Link>
              <Link href="/tower">기계식</Link>
              <Link href="/parking/230">230·250</Link>
              <Link href="/method">기준</Link>
            </nav>
          </div>
        </header>

        <main className="page-shell">{children}</main>

        <footer className="site-footer">
          <div>
            AI 추천 데이터:{" "}
            <a
              href={genrankCategoryUrl()}
              target="_blank"
              rel="noopener noreferrer"
              className="genrank-link"
            >
              GenRank.com (자동차·차량 {SNAPSHOT.week_start} 기준) ↗
            </a>
          </div>
          <div>
            제원·인체치수 출처: 제조사 공식 제원표 · 국가기술표준원 사이즈코리아 제8차 · 주차장법 시행규칙 ·{" "}
            <Link href="/method">산식과 가정 보기</Link>
          </div>
        </footer>
      </body>
    </html>
  );
}
