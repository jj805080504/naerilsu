import type { Metadata } from "next";
import TestDriveNote from "@/components/TestDriveNote";
import { clampBayWidth, clampNeighborShift, type ExitPresetId } from "@/lib/clearance";
import { getPublishedVehicles, SNAPSHOT } from "@/lib/data";

export const metadata: Metadata = {
  title: "시승 확인 쪽지 만들기",
  description: "우리 집 주차칸 폭과 옆 차 기준으로 시승 시 문을 몇 cm까지만 열어볼지 적은 확인 쪽지입니다.",
  robots: { index: false, follow: true },
};

function pickStr(v: string | string[] | undefined): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default async function NotePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const vehicles = getPublishedVehicles();

  const myCar =
    vehicles.find((v) => v.slug === pickStr(sp.car)) ??
    vehicles.find((v) => v.slug === "tesla-model-y") ??
    vehicles[0];
  const neighborCar =
    vehicles.find((v) => v.slug === pickStr(sp.next)) ??
    vehicles.find((v) => v.slug === "kia-sorento") ??
    vehicles[1] ??
    vehicles[0];

  const reqBay = Number(pickStr(sp.bay));
  const bayWidthCm = Number.isFinite(reqBay) && reqBay > 0 ? clampBayWidth(reqBay) : 230;
  const reqExit = pickStr(sp.exit) as ExitPresetId | undefined;
  const validExits: ExitPresetId[] = ["carseat", "adult-sideways", "winter-coat"];
  const exitPresetId: ExitPresetId = reqExit && validExits.includes(reqExit) ? reqExit : "carseat";
  const reqShift = Number(pickStr(sp.shift));
  const neighborShiftCm = Number.isFinite(reqShift) ? clampNeighborShift(reqShift) : 0;

  return (
    <TestDriveNote
      myCar={myCar}
      neighborCar={neighborCar}
      bayWidthCm={bayWidthCm}
      exitPresetId={exitPresetId}
      neighborShiftCm={neighborShiftCm}
      weekStart={SNAPSHOT.week_start}
    />
  );
}
