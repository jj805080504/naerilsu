import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { computeClearance } from "@/lib/clearance";
import {
  genrankQuestionUrl,
  getPublishedVehicles,
  getQuestionBySlug,
  getVehicleBySlug,
  SITE_URL,
  SNAPSHOT,
} from "@/lib/data";

interface QuestionPageProps {
  params: Promise<{ slug: string }>;
}

export function generateStaticParams() {
  return SNAPSHOT.questions.map((q) => ({ slug: q.slug }));
}

export async function generateMetadata({ params }: QuestionPageProps): Promise<Metadata> {
  const { slug } = await params;
  const q = getQuestionBySlug(slug);
  if (!q) return {};

  const title = `“${q.text}” 추천 차, 230cm 칸에서 내릴 수 있을까`;
  const description = `GenRank ${q.week_start} 기준 “${q.text}” 답변에 등장한 ${q.cars.length}개 차종을 230cm 구축 주차칸(쏘렌토 옆)에 세워 문 열림 간격을 비교합니다.`;
  return {
    title,
    description,
    alternates: { canonical: `${SITE_URL}/questions/${q.slug}` },
    openGraph: {
      title,
      description,
      images: [
        {
          url: `/api/og?type=question&slug=${encodeURIComponent(q.slug)}`,
          width: 1200,
          height: 630,
          alt: title,
        },
      ],
    },
  };
}

export default async function QuestionDetailPage({ params }: QuestionPageProps) {
  const { slug } = await params;
  const q = getQuestionBySlug(slug);
  if (!q) notFound();

  const sorento = getVehicleBySlug("kia-sorento") ?? getPublishedVehicles()[0];

  const rows = q.cars
    .map((item) => {
      const car = getVehicleBySlug(item.slug);
      if (!car) return null;
      const c230 = computeClearance({
        bayWidthCm: 230,
        myCar: car,
        neighborCar: sorento,
        exitPresetId: "carseat",
      });
      return { item, car, c230 };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const okCount = rows.filter((r) => r.c230.verdict === "ok" || r.c230.verdict === "sliding").length;

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "내릴 수는 있어요?", item: SITE_URL },
      { "@type": "ListItem", position: 2, name: q.text, item: `${SITE_URL}/questions/${q.slug}` },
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
          <Link href="/">← 문 열어보기</Link> · GenRank 질문 ({q.week_start})
        </p>
        <h1 className="hero-title">“{q.text}”</h1>
        <p className="hero-sub tnum">
          이 질문에 AI가 추천한 {rows.length}대 중 230cm 구축 칸(쏘렌토 옆)에서 바구니 카시트(44cm)를 들고
          내릴 수 있는 차는 <strong>{okCount}대</strong>입니다.{" "}
          <a
            href={genrankQuestionUrl(q.slug)}
            target="_blank"
            rel="noopener noreferrer"
            className="genrank-link"
          >
            GenRank 원문 ↗
          </a>
        </p>
      </div>

      <ul className="ledger-list" style={{ marginTop: "14px" }}>
        {rows.map(({ item, car, c230 }) => {
          const badgeClass =
            c230.verdict === "stuck"
              ? "badge badge-stuck"
              : c230.verdict === "squeeze"
              ? "badge badge-squeeze"
              : "badge badge-ok";
          return (
            <li key={car.slug}>
              <Link
                href={`/?bay=230&car=${car.slug}&next=kia-sorento&exit=carseat`}
                className="ledger-row"
              >
                <div>
                  <div className="ledger-title">{car.name}</div>
                  <div className="ledger-sub tnum">
                    전폭 {car.width_mm}mm · AI {item.mentions}/{q.response_count}개 모델 추천
                  </div>
                </div>
                <span className={`${badgeClass} tnum`}>
                  {c230.isSlidingDoor
                    ? `슬라이딩 · ${Math.round(c230.bodyGapCm)}cm`
                    : `${Math.round(c230.bodyGapCm)}cm · ${
                        c230.verdict === "stuck" ? "카시트 걸림" : c230.verdict === "squeeze" ? "비좁음" : "통과"
                      }`}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </>
  );
}
