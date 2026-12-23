import Link from "next/link";
import DoorScene, { type DoorQuoteItem } from "@/components/DoorScene";
import {
  clampBayWidth,
  clampNeighborShift,
  computeClearance,
  type ExitPresetId,
} from "@/lib/clearance";
import {
  genrankCategoryUrl,
  getPublishedVehicles,
  getVehicleInfo,
  SITE_URL,
  SNAPSHOT,
} from "@/lib/data";

interface HomePageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function pickStr(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const sp = await searchParams;
  const vehicles = getPublishedVehicles();

  const reqCar = pickStr(sp.car);
  const reqNext = pickStr(sp.next);
  const reqBay = Number(pickStr(sp.bay));
  const reqExit = pickStr(sp.exit) as ExitPresetId | undefined;
  const reqShift = Number(pickStr(sp.shift));
  const reqState = pickStr(sp.state);

  const initialCarSlug =
    vehicles.find((v) => v.slug === reqCar)?.slug ??
    vehicles.find((v) => v.slug === "tesla-model-y")?.slug ??
    vehicles[0].slug;
  const initialNeighborSlug =
    vehicles.find((v) => v.slug === reqNext)?.slug ??
    vehicles.find((v) => v.slug === "kia-sorento")?.slug ??
    vehicles[1]?.slug ??
    vehicles[0].slug;
  const initialBayCm = Number.isFinite(reqBay) && reqBay > 0 ? clampBayWidth(reqBay) : 230;
  const validExits: ExitPresetId[] = ["carseat", "adult-sideways", "winter-coat"];
  const initialExit: ExitPresetId =
    reqExit && validExits.includes(reqExit) ? reqExit : "carseat";
  const initialShiftCm = Number.isFinite(reqShift) ? clampNeighborShift(reqShift) : 0;
  const statusMode: "normal" | "empty" | "slow" | "error" =
    reqState === "empty" || reqState === "slow" || reqState === "error" ? reqState : "normal";

  const quoteMap: Record<string, DoorQuoteItem | undefined> = {};
  for (const v of vehicles) {
    const info = getVehicleInfo(v.slug);
    const q = info?.quotes?.[0];
    if (q) {
      quoteMap[v.slug] = {
        quote: q.quote,
        model_label: q.model_label,
        week_start: q.week_start,
        question_slug: q.question_slug,
      };
    }
  }

  const weeklyMovers = SNAPSHOT.weekly_movers
    .map((m) => {
      const spec = vehicles.find((v) => v.slug === m.slug);
      if (!spec) return null;
      return {
        slug: spec.slug,
        name: spec.name,
        shortName: spec.shortName,
        category_rank: m.category_rank,
        previous_rank: m.previous_rank,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const sorento = vehicles.find((v) => v.slug === "kia-sorento") ?? vehicles[0];

  const datasetJsonLd = {
    "@context": "https://schema.org",
    "@type": "Dataset",
    name: "내릴 수는 있어요? — AI 추천 자동차 230cm 주차칸 문 열림 실측 데이터",
    description:
      "GenRank.com 주간 자동차 추천 데이터와 제조사 공식 제원표·주차장법 시행규칙·사이즈코리아 인체치수를 결합한 문 열림 및 기계식 주차장 기준 데이터셋",
    url: SITE_URL,
    dateModified: SNAPSHOT.week_start,
    creator: { "@type": "Organization", name: "내릴 수는 있어요?" },
    isBasedOn: genrankCategoryUrl(),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(datasetJsonLd) }}
      />

      <div className="hero-compact">
        <h1 className="hero-title">내릴 수는 있어요?</h1>
        <p className="hero-sub">
          AI가 추천한 차를 우리 아파트 주차칸에 세우고, 문을 열어봅니다.
        </p>
      </div>

      <DoorScene
        vehicles={vehicles}
        initialCarSlug={initialCarSlug}
        initialNeighborSlug={initialNeighborSlug}
        initialBayCm={initialBayCm}
        initialExit={initialExit}
        initialShiftCm={initialShiftCm}
        quoteMap={quoteMap}
        weekStart={SNAPSHOT.week_start}
        weeklyMovers={weeklyMovers}
        statusMode={statusMode}
      />

      {/* Below-the-fold editorial ledger: zero card grid, clean scannable rows */}
      <section className="section-block" aria-labelledby="cars-ledger-heading">
        <h2 id="cars-ledger-heading" className="section-heading">
          230cm 구축 칸 · 쏘렌토 옆에 세운 AI 추천 차 {vehicles.length}대
        </h2>
        <p className="section-lead">
          GenRank {SNAPSHOT.week_start} 주간 자동차 {SNAPSHOT.stats.questions_count}개 질문({SNAPSHOT.stats.total_answers}개 AI 답변)에 등장한 검증 차종입니다.{" "}
          <a
            href={genrankCategoryUrl()}
            target="_blank"
            rel="noopener noreferrer"
            className="genrank-link"
          >
            GenRank 순위 보기 ↗
          </a>
        </p>

        <ul className="ledger-list">
          {vehicles.slice(0, 14).map((car) => {
            const info = getVehicleInfo(car.slug);
            const c = computeClearance({
              bayWidthCm: 230,
              myCar: car,
              neighborCar: sorento,
              exitPresetId: "carseat",
            });
            const badgeClass =
              c.verdict === "stuck"
                ? "badge badge-stuck"
                : c.verdict === "squeeze"
                ? "badge badge-squeeze"
                : "badge badge-ok";
            return (
              <li key={car.slug}>
                <Link href={`/cars/${car.slug}`} className="ledger-row">
                  <div>
                    <div className="ledger-title">
                      {info?.category_rank ? `#${info.category_rank} ` : ""}
                      {car.name}
                    </div>
                    <div className="ledger-sub tnum">
                      전폭 {car.width_mm}mm · {info?.mentions ?? 0}회 언급 ({SNAPSHOT.week_start})
                    </div>
                  </div>
                  <span className={`${badgeClass} tnum`}>
                    {c.isSlidingDoor
                      ? `슬라이딩 · ${Math.round(c.bodyGapCm)}cm`
                      : `${Math.round(c.bodyGapCm)}cm · ${
                          c.verdict === "stuck"
                            ? "카시트 걸림"
                            : c.verdict === "squeeze"
                            ? "비좁음"
                            : "여유"
                        }`}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="section-block" aria-labelledby="tower-callout-heading">
        <h2 id="tower-callout-heading" className="section-heading">
          “주차가 편하다”고 추천한 차, 기계식 주차장에도 들어갈까?
        </h2>
        <p className="section-lead">
          {SNAPSHOT.week_start} 기준 AI가 주차 편의를 직접 언급한 답변{" "}
          <strong className="tnum">{SNAPSHOT.stats.parking_praise_total}건</strong> 중{" "}
          <strong className="tnum">{SNAPSHOT.stats.parking_praise_exceeding}건</strong>이
          기존 표준 중형 기계식 규격(전고 1,550mm · 중량 1,850kg)을 넘는 차를 추천했습니다.
          레이 EV는 230cm 칸에서 슬라이딩 도어로 유리하지만, 전고 1,710mm로 1,550mm 기계식 기준을 넘습니다.
        </p>
        <div className="action-row">
          <Link href="/tower" className="btn-secondary">
            전수 검증 {SNAPSHOT.stats.parking_praise_exceeding}/{SNAPSHOT.stats.parking_praise_total}건 보기
          </Link>
          <Link href="/parking/230" className="btn-secondary">
            230 · 250 · 260cm 비교
          </Link>
        </div>
      </section>

      <section className="section-block" aria-labelledby="questions-heading">
        <h2 id="questions-heading" className="section-heading">
          GenRank AI 질문별로 바로 열어보기
        </h2>
        <ul className="ledger-list">
          {SNAPSHOT.questions.slice(0, 8).map((q) => (
            <li key={q.slug}>
              <Link href={`/questions/${q.slug}`} className="ledger-row">
                <span className="ledger-title">{q.text}</span>
                <span className="ledger-sub tnum">
                  추천 차 {q.cars.length}종 · {q.week_start}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
