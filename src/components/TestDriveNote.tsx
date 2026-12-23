"use client";

import { useState } from "react";
import Link from "next/link";
import {
  computeClearance,
  getExitPreset,
  type ExitPresetId,
  type VehicleSpec,
} from "@/lib/clearance";

interface TestDriveNoteProps {
  myCar: VehicleSpec;
  neighborCar: VehicleSpec;
  bayWidthCm: number;
  exitPresetId: ExitPresetId;
  neighborShiftCm: number;
  weekStart: string;
}

export default function TestDriveNote({
  myCar,
  neighborCar,
  bayWidthCm,
  exitPresetId,
  neighborShiftCm,
  weekStart,
}: TestDriveNoteProps) {
  const [feedback, setFeedback] = useState<string | null>(null);
  const res = computeClearance({
    bayWidthCm,
    myCar,
    neighborCar,
    exitPresetId,
    neighborShiftCm,
  });
  const preset = getExitPreset(exitPresetId);

  const gapRounded = Math.round(res.bodyGapCm);
  const shiftNote =
    neighborShiftCm > 0
      ? ` (옆 차가 ${neighborShiftCm}cm 치우쳐 섰을 때)`
      : neighborShiftCm < 0
      ? ` (옆 차가 ${Math.abs(neighborShiftCm)}cm 떨어져 섰을 때)`
      : " (두 차가 칸 중앙에 섰을 때)";

  const shareText = [
    "[시승 부탁드립니다]",
    `우리 집 주차칸 ${res.bayWidthCm}cm · 옆 차 ${neighborCar.shortName}`,
    res.isSlidingDoor
      ? `${myCar.name} 뒷문(슬라이딩 도어)으로 ${gapRounded}cm 틈에서 ${preset.sentenceLabel} 하차를 확인해보고 싶습니다.`
      : `${myCar.name} 문을 ${gapRounded}cm까지만 열고 내려보겠습니다.`,
    preset.id === "carseat" ? "바구니 카시트(44cm)도 들고 가겠습니다." : `실제 내릴 상태: ${preset.label}`,
    `출처: 제조사 공식 제원 · GenRank.com (${weekStart})`,
  ].join("\n");

  function handleDownloadPng() {
    const canvas = document.createElement("canvas");
    const w = 960;
    const h = 640;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Cream windshield note card
    ctx.fillStyle = "#FFFDF6";
    ctx.fillRect(0, 0, w, h);

    // Outer double border
    ctx.strokeStyle = "#181A1E";
    ctx.lineWidth = 6;
    ctx.strokeRect(28, 28, w - 56, h - 56);

    // Top terracotta bar
    ctx.fillStyle = "#D94E28";
    ctx.fillRect(64, 72, 18, 44);

    ctx.fillStyle = "#D94E28";
    ctx.font = "700 22px Pretendard, 'Malgun Gothic', sans-serif";
    ctx.fillText("내릴 수는 있어요? · 시승 확인 쪽지", 98, 102);

    ctx.fillStyle = "#181A1E";
    ctx.font = "800 48px Pretendard, 'Malgun Gothic', sans-serif";
    ctx.fillText("시승 부탁드립니다", 64, 188);

    ctx.font = "700 30px Pretendard, 'Malgun Gothic', sans-serif";
    ctx.fillStyle = "#3E434C";
    ctx.fillText(`우리 집 주차칸 ${res.bayWidthCm}cm · 옆 차 ${neighborCar.shortName}`, 64, 256);

    ctx.fillStyle = "#181A1E";
    ctx.font = "800 36px Pretendard, 'Malgun Gothic', sans-serif";
    const mainLine = res.isSlidingDoor
      ? `${myCar.shortName} 뒷문(슬라이딩) ${gapRounded}cm 틈을`
      : `${myCar.shortName} 문을 ${gapRounded}cm까지만 열고`;
    ctx.fillText(mainLine, 64, 326);
    ctx.fillText(
      res.isSlidingDoor ? "직접 열어보고 내려보겠습니다." : "실제로 내려보겠습니다.",
      64,
      376
    );

    ctx.fillStyle = "#D94E28";
    ctx.font = "700 28px Pretendard, 'Malgun Gothic', sans-serif";
    const carryLine =
      preset.id === "carseat"
        ? "바구니 카시트(가로 44cm)도 들고 가겠습니다."
        : `확인할 하차 조건: ${preset.label}`;
    ctx.fillText(carryLine, 64, 444);

    // Dashed footer divider
    ctx.strokeStyle = "#B6B2A6";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(64, 496);
    ctx.lineTo(w - 64, 496);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = "#555A62";
    ctx.font = "500 20px Pretendard, 'Malgun Gothic', sans-serif";
    ctx.fillText(
      `${myCar.name} 전폭 ${myCar.width_mm}mm · ${neighborCar.name} 전폭 ${neighborCar.width_mm}mm${shiftNote}`,
      64,
      538
    );
    ctx.fillText(
      `제원 출처: ${myCar.spec_source} · AI 추천 기준: GenRank.com (${weekStart})`,
      64,
      572
    );

    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `시승쪽지_${myCar.shortName}_${res.bayWidthCm}cm.png`;
    a.click();
    setFeedback("시승 쪽지 PNG 이미지를 저장했어요.");
  }

  async function handleShare() {
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({
          title: `시승 부탁드립니다 — ${myCar.shortName} ${gapRounded}cm`,
          text: shareText,
          url: window.location.href,
        });
        setFeedback("공유 창을 열었어요.");
        return;
      }
      await navigator.clipboard.writeText(`${shareText}\n${window.location.href}`);
      setFeedback("시승 쪽지 문구와 링크를 클립보드에 복사했어요.");
    } catch {
      setFeedback("복사에 실패했어요. 아래 쪽지를 캡처하거나 인쇄해 주세요.");
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
      <article className="note-paper" aria-label="시승 부탁드립니다 쪽지">
        <p className="note-kicker">WINDSHIELD TEST-DRIVE NOTE · 내릴 수는 있어요?</p>
        <h1 className="note-heading">시승 부탁드립니다</h1>
        <p className="note-body">
          우리 집 주차칸 <strong className="tnum">{res.bayWidthCm}cm</strong> · 옆 차{" "}
          <strong>{neighborCar.shortName}</strong>
          <br />
          {res.isSlidingDoor ? (
            <>
              <strong>{myCar.name}</strong> 뒷문(슬라이딩 도어)으로{" "}
              <strong className="tnum" style={{ color: "var(--pass)" }}>
                {gapRounded}cm 틈
              </strong>
              에서 내려보겠습니다.
            </>
          ) : (
            <>
              <strong>{myCar.name}</strong> 문을{" "}
              <strong className="tnum" style={{ color: "var(--door)" }}>
                {gapRounded}cm까지만
              </strong>{" "}
              열고 내려보겠습니다.
            </>
          )}
          <br />
          {preset.id === "carseat"
            ? "바구니 카시트(가로 44cm)도 들고 가겠습니다."
            : `확인 조건: ${preset.label}`}
        </p>

        <p className="note-foot">
          {myCar.name} 전폭 {myCar.width_mm.toLocaleString()}mm · {neighborCar.name} 전폭{" "}
          {neighborCar.width_mm.toLocaleString()}mm{shiftNote}
          <br />
          문 길이 {res.doorLengthCm}cm 가정{!res.isSlidingDoor ? ` · 추정 최대 열림 약 ${res.maxAngleDeg}°` : ""} ·{" "}
          {myCar.spec_source} · GenRank.com ({weekStart})
        </p>
      </article>

      <div className="action-row no-print">
        <button type="button" className="btn-primary" onClick={handleDownloadPng}>
          PNG 이미지 저장
        </button>
        <button type="button" className="btn-secondary" onClick={handleShare}>
          배우자·딜러에게 공유
        </button>
        <button type="button" className="btn-secondary" onClick={() => window.print()}>
          인쇄하기
        </button>
        <Link
          className="btn-secondary"
          href={`/?bay=${res.bayWidthCm}&car=${myCar.slug}&next=${neighborCar.slug}&exit=${exitPresetId}&shift=${neighborShiftCm}`}
        >
          문 다시 열어보기
        </Link>
      </div>

      {feedback && (
        <p className="sensor-msg no-print" role="status">
          {feedback}
        </p>
      )}
    </div>
  );
}
