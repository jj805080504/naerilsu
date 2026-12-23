import { ImageResponse } from "next/og";
import { computeClearance } from "@/lib/clearance";
import { getQuestionBySlug, getVehicleBySlug, SNAPSHOT } from "@/lib/data";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type") || "home";
  const slug = searchParams.get("slug") || "";
  const preset = searchParams.get("preset") || "230";

  let kicker = "내릴 수는 있어요? · 230cm 구축 아파트 주차칸";
  let headline = "AI가 추천한 1등 차, 우리 칸에서 내릴 수 있을까요?";
  let metric = "39cm";
  let sub = `테슬라 Model Y · 옆 차 쏘렌토 · GenRank ${SNAPSHOT.week_start}`;
  let accent = "#D94E28";

  if (type === "car" && slug) {
    const car = getVehicleBySlug(slug);
    const sorento = getVehicleBySlug("kia-sorento");
    if (car && sorento) {
      const c = computeClearance({
        bayWidthCm: 230,
        myCar: car,
        neighborCar: sorento,
        exitPresetId: "carseat",
      });
      kicker = `${car.segment} · 전폭 ${car.width_mm}mm`;
      headline = `${car.name}, 230cm 칸에서 문이 몇 cm 열릴까`;
      metric = c.isSlidingDoor ? `슬라이딩 ${Math.round(c.bodyGapCm)}cm` : `${Math.round(c.bodyGapCm)}cm`;
      sub = c.verdictHeadline + ` · GenRank ${SNAPSHOT.week_start}`;
      accent = c.verdict === "stuck" ? "#D94E28" : c.verdict === "squeeze" ? "#C97A10" : "#1C6B48";
    }
  } else if (type === "question" && slug) {
    const q = getQuestionBySlug(slug);
    if (q) {
      kicker = `GenRank AI 질문 · ${q.week_start}`;
      headline = `“${q.text}”`;
      metric = `${q.cars.length}종 비교`;
      sub = "230cm 구축 아파트 주차칸에서 바구니 카시트(44cm) 들고 내려보기";
    }
  } else if (type === "tower") {
    kicker = `기계식 주차장 전수 검증 · GenRank ${SNAPSHOT.week_start}`;
    headline = `AI가 “주차 편하다”고 추천한 차, 표준 중형 규격 초과`;
    metric = `${SNAPSHOT.stats.parking_praise_exceeding}/${SNAPSHOT.stats.parking_praise_total}건`;
    sub = "기존 표준 중형 기계식 기준: 전고 1,550mm · 공차중량 1,850kg";
  } else if (type === "parking") {
    kicker = "주차장법 시행규칙 구획별 비교";
    headline = `${preset}cm 주차칸에서 AI 추천 차 문 열어보기`;
    metric = `${preset}cm`;
    sub = `쏘렌토 옆 정중앙 기준 · GenRank ${SNAPSHOT.week_start}`;
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          background: "#24272C",
          color: "#F3F0E6",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "56px 64px",
          fontFamily: "sans-serif",
          borderLeft: `22px solid ${accent}`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "14px", fontSize: 26, opacity: 0.85 }}>
          <div style={{ width: 16, height: 32, background: accent, borderRadius: 3 }} />
          <span>{kicker}</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div style={{ fontSize: 54, fontWeight: 800, lineHeight: 1.2, letterSpacing: "-0.02em" }}>
            {headline}
          </div>
          <div style={{ display: "flex", alignItems: "baseline", gap: "24px" }}>
            <span style={{ fontSize: 82, fontWeight: 900, color: accent }}>{metric}</span>
            <span style={{ fontSize: 26, color: "#D4D7DC" }}>{sub}</span>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            borderTop: "2px dashed rgba(243,240,230,0.28)",
            paddingTop: "20px",
            fontSize: 22,
            color: "#B4B9C2",
          }}
        >
          <span>내릴 수는 있어요? (naerilsu.vercel.app)</span>
          <span>제조사 공식 제원 · 주차장법 시행규칙 · GenRank.com</span>
        </div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}
