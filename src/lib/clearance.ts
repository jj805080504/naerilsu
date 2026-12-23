export type ExitPresetId = "adult-sideways" | "winter-coat" | "carseat" | "stroller-bag";

export interface ExitPreset {
  id: ExitPresetId;
  label: string;
  sentenceLabel: string;
  requiredClearCm: number;
  comfortableCm: number;
  basisNote: string;
  seatRow: "front" | "rear";
}

/**
 * Exit clearance thresholds grounded in primary Korean / manufacturer specs:
 * - Size Korea 8th Korean Anthropometric Survey (20s male standard torso):
 *   chest depth 20.8cm, bust depth 21.4cm, shoulder breadth 40.2cm.
 * - CYBEX Cloud T i-Size & Maxi-Cosi CabrioFix i-Size: infant carrier width 44.0cm.
 * - Door panel thickness / hinge swing offset is simplified as ~9cm inner deduction
 *   when judging free passage next to the open door edge, OR we clearly separate:
 *   1) bodyGapCm = pure car-to-car gap = bayCm - (myWidthCm + neighborWidthCm)/2 - neighborShiftCm
 *   2) effectivePassCm = pure gap minus simplified door-edge thickness allowance (8cm)
 *      (for sliding doors on rear row, door-edge swing deduction is 0cm!).
 */
export const DOOR_THICKNESS_CM = 8;

export const EXIT_PRESETS: ExitPreset[] = [
  {
    id: "carseat",
    label: "바구니 카시트 (44cm)",
    sentenceLabel: "바구니 카시트",
    requiredClearCm: 44,
    comfortableCm: 54,
    basisNote: "싸이벡스 클라우드 T·맥시코시 카브리오픽스 공식 가로 폭 44cm 기준",
    seatRow: "rear",
  },
  {
    id: "adult-sideways",
    label: "운전자 혼자 (옆으로)",
    sentenceLabel: "운전자 혼자",
    requiredClearCm: 28,
    comfortableCm: 42,
    basisNote: "사이즈코리아 제8차 조사 성인 가슴두께 21.4cm + 팔·옷 여유 / 정면 어깨너비 40.2cm",
    seatRow: "front",
  },
  {
    id: "winter-coat",
    label: "겨울 패딩 입고",
    sentenceLabel: "겨울 패딩 입고",
    requiredClearCm: 35,
    comfortableCm: 48,
    basisNote: "성인 가슴두께 21.4cm + 두꺼운 겨울 패딩·가방 여유 약 13~14cm 가정",
    seatRow: "front",
  },
];

export interface VehicleSpec {
  slug: string;
  name: string;
  shortName: string;
  brand: string;
  segment: string;
  fuel: string;
  length_mm: number;
  width_mm: number;
  height_min_mm: number;
  height_max_mm: number;
  weight_min_kg: number;
  weight_max_kg: number;
  trim_note: string;
  door_type: "swing" | "sliding";
  rear_door_type: "swing" | "sliding" | "sliding-passenger-only";
  est_door_length_cm: number;
  spec_source: string;
  spec_url: string;
  aliases: string[];
}

export type VerdictLevel = "stuck" | "squeeze" | "ok" | "sliding";

export interface ClearanceResult {
  bayWidthCm: number;
  myWidthCm: number;
  neighborWidthCm: number;
  neighborShiftCm: number;
  /** Pure body-to-body gap between my car and the neighbor car (cm); <= 0 means cars overlap */
  bodyGapCm: number;
  /** True when rawGapMm <= 0 (parking physically impossible without overlap) */
  isOverlap: boolean;
  /** Effective pass-through width after simplified door-edge thickness (or full gap for sliding rear door) */
  effectivePassCm: number;
  /** Estimated max hinge angle (deg) before hitting neighbor (or capped at 65deg if clear) */
  maxAngleDeg: number;
  /** True only if a swing door actually contacts the neighbor car before reaching full 65deg opening */
  willHitNeighbor: boolean;
  /** Whether this exit mode uses a sliding door */
  isSlidingDoor: boolean;
  /** Note when sliding door is passenger-side (right) only (e.g. Kia Ray / Ray EV) */
  slidingSideNote: string | null;
  verdict: VerdictLevel;
  verdictHeadline: string;
  verdictDetail: string;
  marginCm: number;
  doorLengthCm: number;
}

export function clampBayWidth(cm: number): number {
  if (!Number.isFinite(cm)) return 230;
  return Math.max(200, Math.min(300, Math.round(cm)));
}

export function clampNeighborShift(cm: number): number {
  if (!Number.isFinite(cm)) return 0;
  return Math.max(-20, Math.min(25, Math.round(cm)));
}

export function getExitPreset(id: string | null | undefined): ExitPreset {
  return EXIT_PRESETS.find((p) => p.id === id) ?? EXIT_PRESETS[0];
}

export function computeClearance(params: {
  bayWidthCm: number;
  myCar: Pick<VehicleSpec, "width_mm" | "door_type" | "rear_door_type" | "est_door_length_cm" | "shortName">;
  neighborCar: Pick<VehicleSpec, "width_mm" | "shortName">;
  exitPresetId: ExitPresetId;
  /** Positive shift means neighbor parked closer to my side (reduces my gap) */
  neighborShiftCm?: number;
}): ClearanceResult {
  const bayWidthCm = clampBayWidth(params.bayWidthCm);
  const neighborShiftCm = clampNeighborShift(params.neighborShiftCm ?? 0);
  const preset = getExitPreset(params.exitPresetId);

  const myWidthCm = params.myCar.width_mm / 10;
  const neighborWidthCm = params.neighborCar.width_mm / 10;

  // Compute in exact millimeters to prevent IEEE-754 float drift (e.g. 389.5mm -> 39.0cm)
  const rawGapMm = bayWidthCm * 10 - (params.myCar.width_mm + params.neighborCar.width_mm) / 2 - neighborShiftCm * 10;
  const isOverlap = rawGapMm <= 0;
  const bodyGapCm = Math.max(0, Math.round(rawGapMm) / 10);

  const isPassengerOnlySliding = preset.seatRow === "rear" && params.myCar.rear_door_type === "sliding-passenger-only";
  const isSlidingDoor =
    (preset.seatRow === "rear" && (params.myCar.rear_door_type === "sliding" || isPassengerOnlySliding)) ||
    (preset.seatRow === "front" && params.myCar.door_type === "sliding");
  const slidingSideNote = isPassengerOnlySliding
    ? "조수석 쪽(우측) 슬라이딩 도어 기준 · 운전석 쪽 뒷문은 일반 스윙 도어"
    : preset.seatRow === "rear" && params.myCar.rear_door_type === "sliding"
    ? "양쪽 2열 슬라이딩 도어 기준 · 1열 운전석은 일반 스윙 도어"
    : null;

  // True 1:1 swing geometry (capped at 65 degrees max car door opening):
  const doorLengthCm = params.myCar.est_door_length_cm || 110;
  const maxSwingReachCm = doorLengthCm * Math.sin((65 * Math.PI) / 180);
  const willHitNeighbor = !isSlidingDoor && bodyGapCm < maxSwingReachCm;
  const ratio = Math.max(0, Math.min(1, bodyGapCm / doorLengthCm));
  const rawAngleDeg = (Math.asin(ratio) * 180) / Math.PI;
  const maxAngleDeg = isSlidingDoor ? 0 : Math.min(65, Math.round(rawAngleDeg));

  const effectivePassCm = isSlidingDoor
    ? bodyGapCm
    : Math.max(0, Math.round((bodyGapCm - DOOR_THICKNESS_CM) * 10) / 10);

  const marginCm = Math.round((effectivePassCm - preset.requiredClearCm) * 10) / 10;

  if (isOverlap) {
    return {
      bayWidthCm,
      myWidthCm,
      neighborWidthCm,
      neighborShiftCm,
      bodyGapCm: 0,
      isOverlap: true,
      effectivePassCm: 0,
      maxAngleDeg: 0,
      willHitNeighbor: true,
      isSlidingDoor,
      slidingSideNote,
      verdict: "stuck",
      verdictHeadline: "주차 불가 · 두 차 차체가 겹칩니다",
      verdictDetail: `${bayWidthCm}cm 칸에서 ${params.neighborCar.shortName} 옆에 세우면 차체 간격이 0cm 이하입니다.`,
      marginCm: -preset.requiredClearCm,
      doorLengthCm,
    };
  }

  if (isSlidingDoor) {
    if (bodyGapCm >= preset.requiredClearCm) {
      return {
        bayWidthCm,
        myWidthCm,
        neighborWidthCm,
        neighborShiftCm,
        bodyGapCm,
        isOverlap: false,
        effectivePassCm,
        maxAngleDeg: 0,
        willHitNeighbor: false,
        isSlidingDoor: true,
        slidingSideNote,
        verdict: "sliding",
        verdictHeadline: `슬라이딩 도어 · 문콕 없이 ${Math.round(bodyGapCm)}cm`,
        verdictDetail: `${isPassengerOnlySliding ? "조수석 쪽 뒷문이 " : "뒷문이 "}옆으로 열려 ${params.neighborCar.shortName}에 닿지 않습니다. ${preset.sentenceLabel}도 걸림 없이 내립니다.`,
        marginCm,
        doorLengthCm,
      };
    }
    return {
      bayWidthCm,
      myWidthCm,
      neighborWidthCm,
      neighborShiftCm,
      bodyGapCm,
      isOverlap: false,
      effectivePassCm,
      maxAngleDeg: 0,
      willHitNeighbor: false,
      isSlidingDoor: true,
      slidingSideNote,
      verdict: "stuck",
      verdictHeadline: `문은 안 닿지만 통로가 ${Math.round(bodyGapCm)}cm뿐`,
      verdictDetail: `슬라이딩 도어라 문콕은 없지만, 차 사이 틈이 ${preset.requiredClearCm}cm보다 좁아 ${preset.sentenceLabel}가 걸립니다.`,
      marginCm,
      doorLengthCm,
    };
  }

  if (bodyGapCm < preset.requiredClearCm) {
    const shortBy = Math.round((preset.requiredClearCm - bodyGapCm) * 10) / 10;
    return {
      bayWidthCm,
      myWidthCm,
      neighborWidthCm,
      neighborShiftCm,
      bodyGapCm,
      isOverlap: false,
      effectivePassCm,
      maxAngleDeg,
      willHitNeighbor,
      isSlidingDoor: false,
      slidingSideNote: null,
      verdict: "stuck",
      verdictHeadline: `${Math.round(bodyGapCm)}cm에서 쿵 · ${shortBy}cm 모자라요`,
      verdictDetail: `${preset.sentenceLabel}(${preset.requiredClearCm}cm)이 문 틈에 걸립니다. 타기 전에 먼저 내려야 합니다.`,
      marginCm: -shortBy,
      doorLengthCm,
    };
  }

  if (effectivePassCm < preset.requiredClearCm || bodyGapCm < preset.comfortableCm) {
    return {
      bayWidthCm,
      myWidthCm,
      neighborWidthCm,
      neighborShiftCm,
      bodyGapCm,
      isOverlap: false,
      effectivePassCm,
      maxAngleDeg,
      willHitNeighbor,
      isSlidingDoor: false,
      slidingSideNote: null,
      verdict: "squeeze",
      verdictHeadline: willHitNeighbor
        ? `${Math.round(bodyGapCm)}cm에서 쿵 · 몸을 틀어야 내려요`
        : `${Math.round(bodyGapCm)}cm · 몸을 틀어야 내려요`,
      verdictDetail: `문 두께(${DOOR_THICKNESS_CM}cm 가정)를 빼면 실제 통로는 약 ${Math.round(effectivePassCm)}cm. 손으로 문 끝을 잡아야 문콕을 막습니다.`,
      marginCm,
      doorLengthCm,
    };
  }

  return {
    bayWidthCm,
    myWidthCm,
    neighborWidthCm,
    neighborShiftCm,
    bodyGapCm,
    isOverlap: false,
    effectivePassCm,
    maxAngleDeg,
    willHitNeighbor,
    isSlidingDoor: false,
    slidingSideNote: null,
    verdict: "ok",
    verdictHeadline: willHitNeighbor
      ? `${Math.round(bodyGapCm)}cm 여유 · 문콕 전에 여유 있게 내려요`
      : `${Math.round(bodyGapCm)}cm · 끝까지 열어도 안 닿아요`,
    verdictDetail: `${preset.sentenceLabel}를 들고도 옆 차(${params.neighborCar.shortName})에 닿기 전에 여유 있게 열립니다.`,
    marginCm,
    doorLengthCm,
  };
}

export interface TowerStandard {
  id: "old-medium" | "new-medium-2024" | "old-large";
  label: string;
  lawBasis: string;
  length_mm: number;
  width_mm: number;
  height_mm: number;
  weight_kg: number;
}

export const TOWER_STANDARDS: TowerStandard[] = [
  {
    id: "old-medium",
    label: "기존 중형 기계식 (구축 오피스텔·상가 대다수)",
    lawBasis: "주차장법 시행규칙 제16조의2 (국토교통부령 제1279호 기준)",
    length_mm: 5050,
    width_mm: 1900,
    height_mm: 1550,
    weight_kg: 1850,
  },
  {
    id: "new-medium-2024",
    label: "개정 중형 기계식 (2026.03.31 시행 이후 신규·보강 검사 통과)",
    lawBasis: "주차장법 시행규칙 제16조의2 (국토교통부령 제1527호, 기존 장치 자동 소급 미적용)",
    length_mm: 5200,
    width_mm: 2000,
    height_mm: 1850,
    weight_kg: 2350,
  },
  {
    id: "old-large",
    label: "기존 대형 기계식",
    lawBasis: "주차장법 시행규칙 구 제16조의2 (대형 규격)",
    length_mm: 5750,
    width_mm: 2150,
    height_mm: 1850,
    weight_kg: 2200,
  },
];

export interface TowerCheck {
  standardId: TowerStandard["id"];
  status: "pass" | "trim-borderline" | "exceed";
  reasons: string[];
}

export function evaluateTowerFit(car: VehicleSpec, std: TowerStandard = TOWER_STANDARDS[0]): TowerCheck {
  const hardExceed: string[] = [];
  const trimExceed: string[] = [];

  if (car.length_mm > std.length_mm) {
    hardExceed.push(`전장 ${car.length_mm.toLocaleString()}mm (기준 ${std.length_mm.toLocaleString()}mm 초과)`);
  }
  if (car.width_mm > std.width_mm) {
    hardExceed.push(`전폭 ${car.width_mm.toLocaleString()}mm (기준 ${std.width_mm.toLocaleString()}mm 초과)`);
  }
  if (car.height_min_mm > std.height_mm) {
    hardExceed.push(`전고 ${car.height_min_mm.toLocaleString()}mm+ (기준 ${std.height_mm.toLocaleString()}mm 초과)`);
  } else if (car.height_max_mm > std.height_mm) {
    trimExceed.push(`일부 트림 전고 ${car.height_max_mm.toLocaleString()}mm (기준 ${std.height_mm.toLocaleString()}mm 초과)`);
  }
  if (car.weight_min_kg > std.weight_kg) {
    hardExceed.push(`공차중량 ${car.weight_min_kg.toLocaleString()}kg+ (기준 ${std.weight_kg.toLocaleString()}kg 초과)`);
  } else if (car.weight_max_kg > std.weight_kg) {
    trimExceed.push(`상위 트림 중량 ${car.weight_max_kg.toLocaleString()}kg (기준 ${std.weight_kg.toLocaleString()}kg 초과)`);
  }

  if (hardExceed.length > 0) {
    return { standardId: std.id, status: "exceed", reasons: [...hardExceed, ...trimExceed] };
  }
  if (trimExceed.length > 0) {
    return { standardId: std.id, status: "trim-borderline", reasons: trimExceed };
  }
  return { standardId: std.id, status: "pass", reasons: [] };
}
