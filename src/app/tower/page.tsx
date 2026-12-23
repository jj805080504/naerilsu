import type { Metadata } from "next";
import Link from "next/link";
import { evaluateTowerFit, TOWER_STANDARDS } from "@/lib/clearance";
import {
  BODY_STANDARDS,
  genrankQuestionUrl,
  getPublishedVehicles,
  SITE_URL,
  SNAPSHOT,
} from "@/lib/data";

export const metadata: Metadata = {
  title: "기계식 주차장 전수 검증 — “주차 편하다”는 AI 추천 차, 1,550mm·1,850kg 넘을까",
  description: `GenRank ${SNAPSHOT.week_start} 자동차 추천 답변 ${SNAPSHOT.stats.total_answers}건 전수 점검. AI가 주차 편의를 언급한 ${SNAPSHOT.stats.parking_praise_total}건 중 ${SNAPSHOT.stats.parking_praise_exceeding}건이 표준 중형 기계식 규격(1,550mm·1,850kg)을 넘는 차를 추천했습니다.`,
  alternates: { canonical: `${SITE_URL}/tower` },
  openGraph: {
    title: "기계식 주차장 전수 검증 | 내릴 수는 있어요?",
    description: `AI가 주차 편의를 언급한 답변 ${SNAPSHOT.stats.parking_praise_total}건 중 ${SNAPSHOT.stats.parking_praise_exceeding}건이 표준 중형 기계식 규격을 넘습니다.`,
    images: [{ url: "/api/og?type=tower", width: 1200, height: 630, alt: "기계식 주차장 전수 검증" }],
  },
};

export default function TowerPage() {
  const vehicles = getPublishedVehicles();
  const oldMed = TOWER_STANDARDS[0];
  const auditRows = SNAPSHOT.parking_praise_audit;
  const passingCars = vehicles.filter((v) => evaluateTowerFit(v, oldMed).status === "pass");
  const exceedingCars = vehicles.filter((v) => evaluateTowerFit(v, oldMed).status !== "pass");

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "내릴 수는 있어요?", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: "기계식 주차장 전수 검증", item: `${SITE_URL}/tower` },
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
          <Link href="/">← 문 열어보기</Link> · GenRank {SNAPSHOT.week_start} 기준
        </p>
        <h1 className="hero-title tnum">
          AI가 “주차 편하다”고 한 {SNAPSHOT.stats.parking_praise_total}건 중{" "}
          {SNAPSHOT.stats.parking_praise_exceeding}건이 표준 중형 기계식 규격을 넘습니다
        </h1>
        <p className="hero-sub">
          자동차 {SNAPSHOT.stats.questions_count}개 질문 · {SNAPSHOT.stats.total_answers}개 AI 답변 전수 검증 결과.
          공차중량(kg) 언급은 <strong className="tnum">{SNAPSHOT.stats.curb_weight_mention_answers}건</strong>,
          기계식 주차장 언급은 <strong className="tnum">{SNAPSHOT.stats.mech_mention_answers}건</strong>에 그쳤습니다.
        </p>
      </div>

      <section className="section-block">
        <h2 className="section-heading">법정 표준 중형 규격(1,550mm · 1,850kg)과 주의할 점</h2>
        <p className="section-lead">
          {BODY_STANDARDS.source_law_tower}. 개별 기계식 주차장마다 실제 허용 제원이 다르므로{" "}
          <strong>“입고 불가”가 아니라 “표준 중형 규격 초과”</strong>로 표기하며, 반드시 건물 입구 제원판을 확인해야 합니다.
        </p>
        <div className="verdict-strip verdict-squeeze">
          <p className="verdict-headline">가장 엇갈린 사례: 현대 베뉴 · 기아 레이 EV · 기아 EV6</p>
          <p className="verdict-detail">
            • <strong>현대 베뉴</strong>: 네이버 AI가 “기계식 주차장 부담이 적다”고 직접 추천했으나 공식 전고는 1,565~1,585mm로 표준 1,550mm를 넘습니다.
            <br />• <strong>기아 레이 EV</strong>: 230cm 평면 주차칸에선 슬라이딩 도어로 유리하지만, 전고 1,710mm로 1,550mm 기계식 규격을 160mm 초과합니다.
            <br />• <strong>기아 EV6</strong>: 전고는 1,550mm로 경계에 맞추었으나 전 트림 공차중량 1,885~2,100kg으로 중형 1,850kg 기준을 넘습니다.
          </p>
        </div>
      </section>

      <section className="section-block">
        <h2 className="section-heading">
          전수 공개: “주차 편의” 언급 답변 {auditRows.length}건 원문 대조
        </h2>
        <p className="section-lead">
          규격 이내로 통과한 기아 모닝·기아 니로 하이브리드 사례까지 빠짐없이 공개합니다.
        </p>
        <ul className="ledger-list">
          {auditRows.map((row, idx) => (
            <li key={idx} className="ledger-row" style={{ flexDirection: "column", gap: "5px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", width: "100%", gap: "8px", alignItems: "center" }}>
                <strong className="ledger-title">
                  {idx + 1}. {row.recommended_cars.join(" · ")}
                </strong>
                <span className={`badge ${row.exceeds_old_medium ? "badge-stuck" : "badge-ok"}`}>
                  {row.exceeds_old_medium ? "표준 중형 초과" : "표준 중형 이내"}
                </span>
              </div>
              <div className="quote-text">“{row.quote}”</div>
              <div className="ledger-sub">
                {row.exceeding_cars.length > 0
                  ? row.exceeding_cars.map((c) => `${c.name}(${c.reasons.join(", ")})`).join(" / ")
                  : "전장·전폭·전고·공차중량 모두 기존 중형 표준 이내"}
              </div>
              <div className="ledger-sub">
                {row.question_text} · {row.model_label} · {row.week_start} ·{" "}
                <a
                  href={genrankQuestionUrl(row.question_slug)}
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

      <section className="section-block">
        <h2 className="section-heading">
          기존 표준 중형(1,550mm · 1,850kg) 이내 AI 추천 차 ({passingCars.length}종)
        </h2>
        <ul className="ledger-list">
          {passingCars.map((car) => (
            <li key={car.slug}>
              <Link href={`/cars/${car.slug}`} className="ledger-row">
                <div>
                  <div className="ledger-title">{car.name}</div>
                  <div className="ledger-sub tnum">
                    {car.length_mm} × {car.width_mm} × {car.height_min_mm}mm · {car.weight_min_kg}~{car.weight_max_kg}kg
                  </div>
                </div>
                <span className="badge badge-ok">표준 중형 이내</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="verdict-caveat" style={{ marginTop: "10px" }}>
          표준 중형 초과 또는 일부 트림 초과 차종: {exceedingCars.length}종 — 각 차량 상세 페이지에서 2024 개정 중형(2,350kg·1,850mm) 및 대형(2,200kg) 기준도 확인할 수 있습니다.
        </p>
      </section>
    </>
  );
}
