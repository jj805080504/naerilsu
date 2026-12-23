import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { computeClearance } from "@/lib/clearance";
import {
  genrankCategoryUrl,
  getPublishedVehicles,
  getVehicleBySlug,
  SITE_URL,
  SNAPSHOT,
} from "@/lib/data";

const PRESETS: Record<string, { cm: number; label: string; law: string }> = {
  "230": {
    cm: 230,
    label: "230cm 구축 아파트 일반형",
    law: "2019년 3월 1일 주차장법 시행규칙 개정 이전 건축허가 단지(기존 건축물 소급 미적용)",
  },
  "250": {
    cm: 250,
    label: "250cm 신축 일반형",
    law: "2019년 3월 1일 개정 주차장법 시행규칙 제3조 일반형 최소 너비(기존 대비 +20cm)",
  },
  "260": {
    cm: 260,
    label: "260cm 확장형",
    law: "2019년 3월 1일 개정 주차장법 시행규칙 제3조 확장형 최소 너비(길이 5.2m)",
  },
};

export function generateStaticParams() {
  return Object.keys(PRESETS).map((preset) => ({ preset }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ preset: string }>;
}): Promise<Metadata> {
  const { preset } = await params;
  const info = PRESETS[preset];
  if (!info) return {};
  const title = `${info.label} 주차칸, AI 추천 차 문이 몇 cm 열릴까`;
  const description = `${info.label}(${info.cm}cm) 쏘렌토 옆에 GenRank ${SNAPSHOT.week_start} 추천 차를 세웠을 때 차 사이 간격과 카시트(44cm) 하차 가능 여부를 비교합니다.`;
  return {
    title,
    description,
    alternates: { canonical: `${SITE_URL}/parking/${preset}` },
    openGraph: {
      title,
      description,
      images: [
        {
          url: `/api/og?type=parking&preset=${preset}`,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
  };
}

export default async function ParkingPresetPage({
  params,
}: {
  params: Promise<{ preset: string }>;
}) {
  const { preset } = await params;
  const info = PRESETS[preset];
  if (!info) notFound();

  const vehicles = getPublishedVehicles();
  const sorento = getVehicleBySlug("kia-sorento") ?? vehicles[0];

  const rows = vehicles.map((car) => ({
    car,
    res: computeClearance({
      bayWidthCm: info.cm,
      myCar: car,
      neighborCar: sorento,
      exitPresetId: "carseat",
    }),
  }));

  const passCount = rows.filter((r) => r.res.verdict === "ok" || r.res.verdict === "sliding").length;

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "내릴 수는 있어요?", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: info.label, item: `${SITE_URL}/parking/${preset}` },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbLd) }}
      />

      <div className="hero-compact">
        <p className="ledger-sub" style={{ margin: "0 0 4px" }}>
          <Link href="/">← 문 열어보기</Link> · 주차장법 시행규칙 기준
        </p>
        <h1 className="hero-title tnum">{info.label} ({info.cm}cm)</h1>
        <p className="hero-sub">
          {info.law}. 쏘렌토(1,900mm) 옆 정중앙 주차 시 GenRank 추천 차 {rows.length}대 중{" "}
          <strong className="tnum">{passCount}대</strong>가 바구니 카시트(44cm)를 들고 바로 내립니다.
        </p>
      </div>

      <div className="preset-chips" style={{ marginBottom: "14px" }}>
        {Object.entries(PRESETS).map(([key, p]) => (
          <Link
            key={key}
            href={`/parking/${key}`}
            className={`preset-chip tnum${key === preset ? " active" : ""}`}
            style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}
          >
            {p.cm}cm {key === "230" ? "구축" : key === "250" ? "신축" : "확장"}
          </Link>
        ))}
      </div>

      <ul className="ledger-list">
        {rows.map(({ car, res }) => {
          const badgeClass =
            res.verdict === "stuck"
              ? "badge badge-stuck"
              : res.verdict === "squeeze"
              ? "badge badge-squeeze"
              : "badge badge-ok";
          return (
            <li key={car.slug}>
              <Link
                href={`/?bay=${info.cm}&car=${car.slug}&next=kia-sorento&exit=carseat`}
                className="ledger-row"
              >
                <div>
                  <div className="ledger-title">{car.name}</div>
                  <div className="ledger-sub tnum">
                    전폭 {car.width_mm}mm · {car.segment}
                  </div>
                </div>
                <span className={`${badgeClass} tnum`}>
                  {res.isSlidingDoor
                    ? `슬라이딩 · ${Math.round(res.bodyGapCm)}cm`
                    : `${Math.round(res.bodyGapCm)}cm · ${
                        res.verdict === "stuck" ? "카시트 걸림" : res.verdict === "squeeze" ? "비좁음" : "여유"
                      }`}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>

      <p className="verdict-caveat" style={{ marginTop: "16px" }}>
        GenRank.com {SNAPSHOT.week_start} 추천 목록 기준 ·{" "}
        <a href={genrankCategoryUrl()} target="_blank" rel="noopener noreferrer" className="genrank-link">
          GenRank 자동차 카테고리 ↗
        </a>
      </p>
    </>
  );
}
