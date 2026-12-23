import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import DoorScene, { type DoorQuoteItem } from "@/components/DoorScene";
import {
  computeClearance,
  evaluateTowerFit,
  TOWER_STANDARDS,
} from "@/lib/clearance";
import {
  genrankQuestionUrl,
  getPublishedVehicles,
  getVehicleBySlug,
  getVehicleInfo,
  SITE_URL,
  SNAPSHOT,
} from "@/lib/data";

interface CarPageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return getPublishedVehicles().map((v) => ({ slug: v.slug }));
}

export async function generateMetadata({ params }: CarPageProps): Promise<Metadata> {
  const { slug } = await params;
  const car = getVehicleBySlug(slug);
  const info = getVehicleInfo(slug);
  if (!car || !info || info.mentions === 0) return {};

  const sorento = getVehicleBySlug("kia-sorento") ?? car;
  const c230 = computeClearance({
    bayWidthCm: 230,
    myCar: car,
    neighborCar: sorento,
    exitPresetId: "carseat",
  });
  const gap = Math.round(c230.bodyGapCm);
  const title = `${car.name}, 230cm 칸에서 문이 ${gap}cm 열릴까`;
  const description = `전폭 ${car.width_mm}mm ${car.name}를 230cm 구축 아파트 주차칸 쏘렌토 옆에 세우면 차 사이 틈은 ${gap}cm. 카시트(44cm) 하차와 기계식 주차장(1,550mm·1,850kg) 기준을 확인하세요.`;

  return {
    title,
    description,
    alternates: { canonical: `${SITE_URL}/cars/${car.slug}` },
    openGraph: {
      title,
      description,
      images: [
        {
          url: `/api/og?type=car&slug=${encodeURIComponent(car.slug)}`,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
  };
}

export default async function CarDetailPage({ params }: CarPageProps) {
  const { slug } = await params;
  const vehicles = getPublishedVehicles();
  const car = vehicles.find((v) => v.slug === slug);
  const info = getVehicleInfo(slug);
  if (!car || !info || info.mentions === 0) {
    notFound();
  }

  const neighbor = vehicles.find((v) => v.slug === "kia-sorento" && v.slug !== car.slug) ?? vehicles[0];
  const quoteMap: Record<string, DoorQuoteItem | undefined> = {};
  for (const v of vehicles) {
    const qi = getVehicleInfo(v.slug)?.quotes?.[0];
    if (qi) {
      quoteMap[v.slug] = {
        quote: qi.quote,
        model_label: qi.model_label,
        week_start: qi.week_start,
        question_slug: qi.question_slug,
      };
    }
  }

  const c230 = computeClearance({ bayWidthCm: 230, myCar: car, neighborCar: neighbor, exitPresetId: "carseat" });
  const c250 = computeClearance({ bayWidthCm: 250, myCar: car, neighborCar: neighbor, exitPresetId: "carseat" });
  const towerResults = TOWER_STANDARDS.map((std) => ({ std, check: evaluateTowerFit(car, std) }));

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "내릴 수는 있어요?", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: car.name, item: `${SITE_URL}/cars/${car.slug}` },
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
          <Link href="/">← 전체 차종</Link> · {car.segment} ·{" "}
          {info.category_rank ? `GenRank #${info.category_rank}` : `${info.mentions}회 언급`} (
          {SNAPSHOT.week_start})
        </p>
        <h1 className="hero-title tnum">
          {car.name}, 230cm 칸에서 {Math.round(c230.bodyGapCm)}cm 열려요
        </h1>
        <p className="hero-sub">
          {neighbor.shortName}({neighbor.width_mm}mm) 옆 기준 · 250cm 신축 칸이면{" "}
          <strong className="tnum">{Math.round(c250.bodyGapCm)}cm</strong>로 넓어집니다.
        </p>
      </div>

      <DoorScene
        vehicles={vehicles}
        initialCarSlug={car.slug}
        initialNeighborSlug={neighbor.slug}
        initialBayCm={230}
        initialExit="carseat"
        initialShiftCm={0}
        quoteMap={quoteMap}
        weekStart={SNAPSHOT.week_start}
        weeklyMovers={[]}
        compactHeader
      />

      <section className="section-block">
        <h2 className="section-heading">공식 제원 범위 (트림별 차이 포함)</h2>
        <ul className="ledger-list">
          <li className="ledger-row">
            <span className="ledger-sub">전장 × 전폭 (미러 제외)</span>
            <strong className="tnum">
              {car.length_mm.toLocaleString()} × {car.width_mm.toLocaleString()} mm
            </strong>
          </li>
          <li className="ledger-row">
            <span className="ledger-sub">전고 (트림 범위)</span>
            <strong className="tnum">
              {car.height_min_mm === car.height_max_mm
                ? `${car.height_min_mm.toLocaleString()} mm`
                : `${car.height_min_mm.toLocaleString()} ~ ${car.height_max_mm.toLocaleString()} mm`}
            </strong>
          </li>
          <li className="ledger-row">
            <span className="ledger-sub">공차중량 (트림 범위)</span>
            <strong className="tnum">
              {car.weight_min_kg.toLocaleString()} ~ {car.weight_max_kg.toLocaleString()} kg
            </strong>
          </li>
          <li className="ledger-row">
            <span className="ledger-sub">2열 도어 방식</span>
            <strong>
              {car.rear_door_type === "sliding"
                ? "양쪽 슬라이딩 도어 (문콕 없음)"
                : car.rear_door_type === "sliding-passenger-only"
                ? "조수석 쪽(우측)만 슬라이딩 · 운전석 쪽은 스윙 도어"
                : "일반 스윙 도어"}
            </strong>
          </li>
        </ul>
        <p className="verdict-caveat" style={{ marginTop: "8px" }}>
          {car.trim_note} · 출처:{" "}
          <a href={car.spec_url} target="_blank" rel="noopener noreferrer" className="genrank-link">
            {car.spec_source} ↗
          </a>
        </p>
      </section>

      <section className="section-block">
        <h2 className="section-heading">기계식 주차장 법정 규격 대조</h2>
        <p className="section-lead">
          개별 주차타워마다 실제 허용 제원이 다르므로, 입구 안내판 숫자를 반드시 함께 확인하세요.
        </p>
        <ul className="ledger-list">
          {towerResults.map(({ std, check }) => (
            <li key={std.id} className="ledger-row">
              <div>
                <div className="ledger-title">{std.label}</div>
                <div className="ledger-sub">
                  {check.reasons.length > 0
                    ? check.reasons.join(" · ")
                    : `전장 ${std.length_mm} · 전폭 ${std.width_mm} · 전고 ${std.height_mm}mm · ${std.weight_kg}kg 기준 이내`}
                </div>
              </div>
              <span
                className={`badge ${
                  check.status === "exceed"
                    ? "badge-stuck"
                    : check.status === "trim-borderline"
                    ? "badge-squeeze"
                    : "badge-ok"
                }`}
              >
                {check.status === "exceed"
                  ? "표준 규격 초과"
                  : check.status === "trim-borderline"
                  ? "일부 트림 초과"
                  : "표준 규격 이내"}
              </span>
            </li>
          ))}
        </ul>
        <div className="action-row" style={{ marginTop: "12px" }}>
          <Link href="/tower" className="btn-secondary">
            기계식 전수 검증 보기
          </Link>
        </div>
      </section>

      {info.quotes.length > 0 && (
        <section className="section-block">
          <h2 className="section-heading">GenRank AI 추천 원문 ({SNAPSHOT.week_start})</h2>
          <ul className="ledger-list">
            {info.quotes.map((q, idx) => (
              <li key={idx} className="ledger-row" style={{ flexDirection: "column", gap: "4px" }}>
                <div className="quote-text">“{q.quote}”</div>
                <div className="ledger-sub">
                  {q.question_text} · {q.model_label} · {q.week_start} ·{" "}
                  <a
                    href={genrankQuestionUrl(q.question_slug)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="genrank-link"
                  >
                    GenRank 원문 ↗
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
