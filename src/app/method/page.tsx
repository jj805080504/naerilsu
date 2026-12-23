import type { Metadata } from "next";
import Link from "next/link";
import { DOOR_THICKNESS_CM, EXIT_PRESETS } from "@/lib/clearance";
import { BODY_STANDARDS, genrankCategoryUrl, SITE_URL, SNAPSHOT, SPECS_CHECKED_AT, SPECS_NOTES } from "@/lib/data";
import { UI_MESSAGES } from "@/lib/messages";

export const metadata: Metadata = {
  title: "계산 기준·출처·가정",
  description:
    "230cm 구축 주차칸 차 사이 간격 산식, 문 열림 추정 각도, 사이즈코리아 제8차 인체치수, 싸이벡스·맥시코시 바구니 카시트 44cm, 주차장법 시행규칙 및 GenRank.com API 연결 기준을 공개합니다.",
  alternates: { canonical: `${SITE_URL}/method` },
};

export default function MethodPage() {
  return (
    <>
      <div className="hero-compact">
        <p className="ledger-sub" style={{ margin: "0 0 4px" }}>
          <Link href="/">← 문 열어보기</Link>
        </p>
        <h1 className="hero-title">계산 기준과 출처</h1>
        <p className="hero-sub">
          추정치와 공식 제원을 분리해 표기하며, 모든 오류 제보를 반영해 정정합니다.
        </p>
      </div>

      <section className="section-block">
        <h2 className="section-heading">1. 차 사이 간격과 문 열림 산식</h2>
        <p className="section-lead">
          두 차가 동일한 폭의 인접 주차칸 정중앙에 나란히 섰을 때 차체 사이의 순수 간격은 아래 산식으로 계산합니다(부동소수점 오차 방지를 위해 정수 mm로 계산 후 cm 반올림).
        </p>
        <pre
          style={{
            background: "var(--surface)",
            padding: "12px",
            borderRadius: "8px",
            overflowX: "auto",
            fontFamily: "var(--font-mono)",
            fontSize: "0.84rem",
            border: "1px solid var(--line)",
          }}
        >
{`차 사이 간격(cm) = 주차칸 폭(cm) - (내 차 전폭 + 옆 차 전폭) / 2 - 옆 차 치우침(cm)
추정 열림 각도   = asin(min(1, 차 사이 간격 / 가정 문 길이))
유효 통과 폭     = 스윙 도어: 차 사이 간격 - ${DOOR_THICKNESS_CM}cm (문 두께 단순화)
                   슬라이딩 도어(레이·레이 EV·카니발 2열): 차 사이 간격 그대로`}
        </pre>
        <p className="verdict-caveat" style={{ marginTop: "8px" }}>
          • 예시: 230cm 구축 칸에 테슬라 Model Y(1,921mm)와 기아 쏘렌토(1,900mm)가 중앙에 서면 230 − (192.1 + 190.0)/2 = 38.95cm (약 39cm).
          <br />• 실제 문 길이·경첩 위치·도어 두께·체형 곡률은 차종마다 다르므로 각도는 가정치(문 길이 96~115cm)로만 표기합니다.
        </p>
      </section>

      <section className="section-block">
        <h2 className="section-heading">2. 인체·카시트·법령 1차 출처</h2>
        <ul className="ledger-list">
          <li className="ledger-row" style={{ flexDirection: "column", gap: "4px" }}>
            <strong className="ledger-title">인체 치수 (성인 하차 폭)</strong>
            <span className="ledger-sub">{BODY_STANDARDS.source_person}</span>
            <a href={BODY_STANDARDS.source_person_url} target="_blank" rel="noopener noreferrer" className="genrank-link">
              국가기술표준원 사이즈코리아 ↗
            </a>
          </li>
          <li className="ledger-row" style={{ flexDirection: "column", gap: "4px" }}>
            <strong className="ledger-title">바구니 카시트 가로 폭 (44cm)</strong>
            <span className="ledger-sub">{BODY_STANDARDS.source_carseat}</span>
          </li>
          <li className="ledger-row" style={{ flexDirection: "column", gap: "4px" }}>
            <strong className="ledger-title">주차구획 및 기계식 주차장 법령</strong>
            <span className="ledger-sub">
              {BODY_STANDARDS.source_law_bay}
              <br />
              {BODY_STANDARDS.source_law_tower}
            </span>
            <a href={BODY_STANDARDS.source_law_url} target="_blank" rel="noopener noreferrer" className="genrank-link">
              국가법령정보센터 주차장법 시행규칙 ↗
            </a>
          </li>
          <li className="ledger-row" style={{ flexDirection: "column", gap: "4px" }}>
            <strong className="ledger-title">차량 제원 ({SPECS_CHECKED_AT} 확인)</strong>
            <span className="ledger-sub">{SPECS_NOTES}</span>
          </li>
          <li className="ledger-row" style={{ flexDirection: "column", gap: "4px" }}>
            <strong className="ledger-title">하차 조건 기준값</strong>
            <span className="ledger-sub">
              {EXIT_PRESETS.map((p) => `${p.label}: 최소 ${p.requiredClearCm}cm / 여유 ${p.comfortableCm}cm (${p.basisNote})`).join(" · ")}
            </span>
          </li>
        </ul>
      </section>

      <section className="section-block">
        <h2 className="section-heading">3. GenRank.com 연결 및 오류·지연 대응 문구</h2>
        <p className="section-lead">
          API 키는 서버 환경변수와 GitHub Actions 비밀변수에만 저장하며 브라우저로 전송하지 않습니다.
          매주 <code>/api/v2/runs?language=ko</code>로 새 주차 완료 여부를 확인해 스냅샷을 갱신하고,
          서버 라우트 <code>/api/freshness</code>에서 최신 주차를 대조합니다.{" "}
          <a href={genrankCategoryUrl()} target="_blank" rel="noopener noreferrer" className="genrank-link">
            GenRank 자동차 카테고리 ↗
          </a>
        </p>
        <ul className="ledger-list">
          <li className="ledger-row">
            <span className="ledger-sub">빈 결과 (`/?state=empty`)</span>
            <span>{UI_MESSAGES.empty(SNAPSHOT.week_start)}</span>
          </li>
          <li className="ledger-row">
            <span className="ledger-sub">느린 응답 (`/?state=slow`)</span>
            <span>{UI_MESSAGES.slow}</span>
          </li>
          <li className="ledger-row">
            <span className="ledger-sub">오류 대체 (`/?state=error`)</span>
            <span>{UI_MESSAGES.error(SNAPSHOT.week_start)}</span>
          </li>
          <li className="ledger-row">
            <span className="ledger-sub">센서 미지원·거부</span>
            <span>{UI_MESSAGES.sensorDenied}</span>
          </li>
        </ul>
      </section>
    </>
  );
}
