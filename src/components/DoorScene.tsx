"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  clampBayWidth,
  clampNeighborShift,
  computeClearance,
  EXIT_PRESETS,
  type ExitPresetId,
  type VehicleSpec,
} from "@/lib/clearance";
import { UI_MESSAGES } from "@/lib/messages";

export interface DoorQuoteItem {
  quote: string;
  model_label: string;
  week_start: string;
  question_slug: string;
}

export interface WeeklyMoverItem {
  slug: string;
  name: string;
  shortName: string;
  category_rank: number | null;
  previous_rank: number | null;
}

export interface DoorSceneProps {
  vehicles: VehicleSpec[];
  initialCarSlug: string;
  initialNeighborSlug: string;
  initialBayCm: number;
  initialExit: ExitPresetId;
  initialShiftCm: number;
  quoteMap: Record<string, DoorQuoteItem | undefined>;
  weekStart: string;
  weeklyMovers: WeeklyMoverItem[];
  statusMode?: "normal" | "empty" | "slow" | "error";
  compactHeader?: boolean;
}

interface SavedBay {
  bayWidthCm: number;
  neighborSlug: string;
  exitPresetId: ExitPresetId;
  savedAt: string;
}

const STORAGE_KEY = "naerilsu_saved_bay_v1";

function playThudSound(audioCtxRef: React.MutableRefObject<AudioContext | null>) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    if (!audioCtxRef.current) {
      audioCtxRef.current = new AudioCtx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(118, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);
    gain.gain.setValueAtTime(0.24, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.15);
  } catch {
    // Audio playback blocked before gesture — visual impact still fires cleanly
  }
}

export default function DoorScene({
  vehicles,
  initialCarSlug,
  initialNeighborSlug,
  initialBayCm,
  initialExit,
  initialShiftCm,
  quoteMap,
  weekStart,
  weeklyMovers,
  statusMode = "normal",
  compactHeader = false,
}: DoorSceneProps) {
  const [carSlug, setCarSlug] = useState(initialCarSlug);
  const [neighborSlug, setNeighborSlug] = useState(initialNeighborSlug);
  const [bayWidthCm, setBayWidthCm] = useState(() => clampBayWidth(initialBayCm));
  const [exitPresetId, setExitPresetId] = useState<ExitPresetId>(initialExit);
  const [neighborShiftCm, setNeighborShiftCm] = useState(() => clampNeighborShift(initialShiftCm));

  // 0 = closed, 1 = opened to exact physical limit (contact point or max 65deg / full slide)
  const [openRatio, setOpenRatio] = useState(0);
  const [hasImpacted, setHasImpacted] = useState(false);
  const [isShaking, setIsShaking] = useState(false);
  const [exitProgress, setExitProgress] = useState(0); // 0 = inside car, 1 = trying to step out
  const [sensorActive, setSensorActive] = useState(false);
  const [sensorMsg, setSensorMsg] = useState<string | null>(null);
  const [savedBay, setSavedBay] = useState<SavedBay | null>(null);
  const [saveToast, setSaveToast] = useState<string | null>(null);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const draggingDoorRef = useRef(false);
  const draggingNeighborRef = useRef<{ startX: number; startShift: number } | null>(null);
  const lastHitTimeRef = useRef(0);
  const sensorBaseAlphaRef = useRef<number | null>(null);
  const userInteractedRef = useRef(false);

  const myCar = useMemo(
    () => vehicles.find((v) => v.slug === carSlug) ?? vehicles[0],
    [vehicles, carSlug]
  );
  const neighborCar = useMemo(
    () => vehicles.find((v) => v.slug === neighborSlug) ?? vehicles[1] ?? vehicles[0],
    [vehicles, neighborSlug]
  );

  const clearance = useMemo(
    () =>
      computeClearance({
        bayWidthCm,
        myCar,
        neighborCar,
        exitPresetId,
        neighborShiftCm,
      }),
    [bayWidthCm, myCar, neighborCar, exitPresetId, neighborShiftCm]
  );

  const activePreset = useMemo(
    () => EXIT_PRESETS.find((p) => p.id === exitPresetId) ?? EXIT_PRESETS[0],
    [exitPresetId]
  );

  const triggerImpact = useCallback((withSound: boolean) => {
    const now = Date.now();
    if (now - lastHitTimeRef.current < 320) return;
    lastHitTimeRef.current = now;
    setHasImpacted(true);
    setIsShaking(true);
    if (withSound) {
      playThudSound(audioCtxRef);
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate(32);
        } catch {
          // ignore
        }
      }
    }
    window.setTimeout(() => setIsShaking(false), 280);
  }, []);

  // Load saved bay from localStorage on mount
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedBay;
        if (parsed && typeof parsed.bayWidthCm === "number") {
          setSavedBay(parsed);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  // Sync interactive state to URL query string without navigation reload
  useEffect(() => {
    if (compactHeader) return;
    const params = new URLSearchParams(window.location.search);
    params.set("bay", String(bayWidthCm));
    params.set("car", carSlug);
    params.set("next", neighborSlug);
    params.set("exit", exitPresetId);
    if (neighborShiftCm !== 0) {
      params.set("shift", String(neighborShiftCm));
    } else {
      params.delete("shift");
    }
    const qs = params.toString();
    window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
  }, [bayWidthCm, carSlug, neighborSlug, exitPresetId, neighborShiftCm, compactHeader]);

  // First-3-seconds auto-demo: starts closed (0-0.5s SSR readable), swings to hit at 1.2s, eases back to invite drag
  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) {
      setOpenRatio(1);
      setExitProgress(1);
      if (!clearance.isSlidingDoor && clearance.maxAngleDeg < 60) {
        setHasImpacted(true);
      }
      return;
    }

    let rafId = 0;
    let t2 = 0;
    const t1 = window.setTimeout(() => {
      if (userInteractedRef.current) return;
      const start = performance.now();
      const duration = 680;
      const step = (now: number) => {
        if (userInteractedRef.current) return;
        const p = Math.min(1, (now - start) / duration);
        // Ease-out cubic swing
        const eased = 1 - Math.pow(1 - p, 3);
        setOpenRatio(eased);
        if (p < 1) {
          rafId = requestAnimationFrame(step);
        } else {
          if (clearance.willHitNeighbor) {
            triggerImpact(false);
          }
          setExitProgress(1);
          // Spring back slightly so the pulsing handle clearly invites dragging
          t2 = window.setTimeout(() => {
            if (!userInteractedRef.current) {
              setOpenRatio(0.72);
            }
          }, 650);
        }
      };
      rafId = requestAnimationFrame(step);
    }, 500);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      cancelAnimationFrame(rafId);
    };
  }, [carSlug, neighborSlug, bayWidthCm, exitPresetId, clearance.isSlidingDoor, clearance.maxAngleDeg, triggerImpact]);

  // Reset impact/exit when user swaps key parameters
  const handleSelectChange = (fn: () => void) => {
    userInteractedRef.current = false;
    setOpenRatio(0);
    setHasImpacted(false);
    setExitProgress(0);
    fn();
  };

  // DeviceOrientation ("폰을 문처럼 돌려보기") handler
  useEffect(() => {
    if (!sensorActive) return;
    sensorBaseAlphaRef.current = null;
    const onOrient = (ev: DeviceOrientationEvent) => {
      if (typeof ev.alpha !== "number") return;
      if (sensorBaseAlphaRef.current === null) {
        sensorBaseAlphaRef.current = ev.alpha;
      }
      // Counter-clockwise / clockwise horizontal swing on flat table
      let delta = ev.alpha - sensorBaseAlphaRef.current;
      if (delta > 180) delta -= 360;
      if (delta < -180) delta += 360;
      const absDeg = Math.abs(delta);
      const maxRef = clearance.isSlidingDoor ? 45 : Math.max(8, clearance.maxAngleDeg);
      const nextRatio = Math.max(0, Math.min(1, absDeg / maxRef));
      userInteractedRef.current = true;
      setOpenRatio(nextRatio);
      if (nextRatio >= 0.96) {
        setExitProgress(1);
        if (clearance.willHitNeighbor) {
          triggerImpact(true);
        }
      }
    };
    window.addEventListener("deviceorientation", onOrient);
    return () => window.removeEventListener("deviceorientation", onOrient);
  }, [sensorActive, clearance.isSlidingDoor, clearance.maxAngleDeg, triggerImpact]);

  async function toggleSensorMode() {
    userInteractedRef.current = true;
    if (sensorActive) {
      setSensorActive(false);
      setSensorMsg(null);
      return;
    }
    if (typeof window === "undefined" || typeof DeviceOrientationEvent === "undefined") {
      setSensorMsg(UI_MESSAGES.sensorDenied);
      return;
    }
    const devOrient = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<"granted" | "denied">;
    };
    if (typeof devOrient.requestPermission === "function") {
      try {
        const perm = await devOrient.requestPermission();
        if (perm === "granted") {
          setSensorActive(true);
          setSensorMsg(UI_MESSAGES.sensorActive);
        } else {
          setSensorMsg(UI_MESSAGES.sensorDenied);
        }
      } catch {
        setSensorMsg(UI_MESSAGES.sensorDenied);
      }
      return;
    }
    // Non-iOS browsers: verify whether an orientation event fires within 600ms (desktop has no gyro)
    let gotReading = false;
    const probe = (e: DeviceOrientationEvent) => {
      if (typeof e.alpha === "number") gotReading = true;
    };
    window.addEventListener("deviceorientation", probe, { once: true });
    setSensorActive(true);
    setSensorMsg(UI_MESSAGES.sensorActive);
    window.setTimeout(() => {
      window.removeEventListener("deviceorientation", probe);
      if (!gotReading) {
        setSensorActive(false);
        setSensorMsg(UI_MESSAGES.sensorDenied);
      }
    }, 650);
  }

  // True 1:1 unified physical scale (both gap AND door use the exact same pxPerCm = 1.48!).
  // Guarantees full breathing room inside viewBox 360x264 so "쿵" never touches bottom edge.
  const pxPerCm = Math.min(1.48, 192 / Math.max(85, clearance.bodyGapCm + 18));
  const visualGapPx = clearance.isOverlap ? 0 : clearance.bodyGapCm * pxPerCm;
  const myCarX = 248;
  const neighborRightX = myCarX - visualGapPx;
  const neighborWidthPx = 112;
  const neighborLeftX = neighborRightX - neighborWidthPx;

  // Chalk parking stripe anchored to my bay center while neighbor shifts across it
  const zeroShiftGapPx = Math.max(0, (clearance.bodyGapCm + neighborShiftCm) * pxPerCm);
  const chalkLineX = myCarX - zeroShiftGapPx / 2;

  // Hinge coordinates on my car's left flank (unified 1:1 scale: 112cm * 1.48 = 165.8px; 54+166 = 220 <= 264!)
  const isRearDoor = activePreset.seatRow === "rear";
  const hingeY = isRearDoor ? 56 : 42;
  const doorVisualLen = clearance.doorLengthCm * pxPerCm;

  // Exact true geometric angle: sin(theta) = bodyGapCm / doorLengthCm, capped at 65deg
  const visualMaxAngleRad = clearance.isSlidingDoor
    ? 0
    : (clearance.maxAngleDeg * Math.PI) / 180;
  const currentAngleRad = openRatio * visualMaxAngleRad;
  const doorTipX = myCarX - Math.sin(currentAngleRad) * doorVisualLen;
  const doorTipY = hingeY + Math.cos(currentAngleRad) * doorVisualLen;

  // Sliding door offset along my car's flank
  const slideOffsetY = clearance.isSlidingDoor ? openRatio * 68 : 0;

  // Convert SVG pointer coordinates for direct drag on door handle
  function clientToSvgPoint(clientX: number, clientY: number) {
    const svg = svgRef.current;
    if (!svg) return { x: myCarX, y: hingeY };
    const rect = svg.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 360,
      y: ((clientY - rect.top) / rect.height) * 264,
    };
  }

  function handleDoorPointerDown(e: React.PointerEvent<SVGGElement>) {
    e.stopPropagation();
    userInteractedRef.current = true;
    draggingDoorRef.current = true;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  }

  function handleDoorPointerMove(e: React.PointerEvent<SVGGElement>) {
    if (!draggingDoorRef.current) return;
    const pt = clientToSvgPoint(e.clientX, e.clientY);
    if (clearance.isSlidingDoor) {
      const next = Math.max(0, Math.min(1, (pt.y - (hingeY + 20)) / 68));
      setOpenRatio(next);
      if (next > 0.75) setExitProgress(1);
      return;
    }
    const dx = Math.max(0, myCarX - pt.x);
    const dy = Math.max(10, pt.y - hingeY);
    const pointerAngle = Math.atan2(dx, dy);
    const nextRatio = Math.max(0, Math.min(1, pointerAngle / Math.max(0.08, visualMaxAngleRad)));
    setOpenRatio(nextRatio);
    if (pointerAngle >= visualMaxAngleRad * 0.96 && clearance.willHitNeighbor) {
      triggerImpact(true);
    }
  }

  function handleDoorPointerUp(e: React.PointerEvent<SVGGElement>) {
    if (!draggingDoorRef.current) return;
    draggingDoorRef.current = false;
    try {
      (e.currentTarget as Element).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (openRatio > 0.35) {
      setExitProgress(1);
    }
  }

  // Horizontal drag on left neighbor car
  function handleNeighborPointerDown(e: React.PointerEvent<SVGGElement>) {
    e.stopPropagation();
    userInteractedRef.current = true;
    draggingNeighborRef.current = { startX: e.clientX, startShift: neighborShiftCm };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  }

  function handleNeighborPointerMove(e: React.PointerEvent<SVGGElement>) {
    if (!draggingNeighborRef.current || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const dxSvg = ((e.clientX - draggingNeighborRef.current.startX) / rect.width) * 360;
    const deltaCm = Math.round(dxSvg / Math.max(0.8, pxPerCm));
    const nextShift = clampNeighborShift(draggingNeighborRef.current.startShift + deltaCm);
    setNeighborShiftCm(nextShift);
    setExitProgress(1);
    if (nextShift > draggingNeighborRef.current.startShift && openRatio > 0.8 && clearance.willHitNeighbor) {
      triggerImpact(false);
    }
  }

  function handleNeighborPointerUp(e: React.PointerEvent<SVGGElement>) {
    if (!draggingNeighborRef.current) return;
    draggingNeighborRef.current = null;
    try {
      (e.currentTarget as Element).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }

  function handleDoorKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      userInteractedRef.current = true;
      const next = Math.min(1, openRatio + 0.15);
      setOpenRatio(next);
      if (next >= 0.95) {
        setExitProgress(1);
        if (clearance.willHitNeighbor) triggerImpact(true);
      }
    } else if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      userInteractedRef.current = true;
      setOpenRatio((r) => Math.max(0, r - 0.15));
    }
  }

  function handleSaveMyBay() {
    const payload: SavedBay = {
      bayWidthCm,
      neighborSlug,
      exitPresetId,
      savedAt: new Date().toISOString().slice(0, 10),
    };
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
      setSavedBay(payload);
      setSaveToast(UI_MESSAGES.savedBayConfirm(bayWidthCm, neighborCar.shortName));
    } catch {
      setSaveToast("브라우저 저장소에 접근할 수 없어 임시로만 적용했어요.");
    }
  }

  // Exit actor geometry at the EXACT same 1:1 physical scale (pxPerCm)
  const actorWidthPx = Math.max(24, activePreset.requiredClearCm * pxPerCm);
  const gapCenterX = neighborRightX + visualGapPx / 2;
  const actorX =
    exitProgress > 0 && !clearance.isOverlap
      ? clearance.verdict === "stuck"
        ? myCarX - Math.min(visualGapPx * 0.5, actorWidthPx * 0.45)
        : gapCenterX
      : myCarX + 26;
  const actorY = isRearDoor ? 156 : 124;

  // Weekly movers fit count against saved bay (or current bay)
  const moverFitInfo = useMemo(() => {
    const refBay = savedBay?.bayWidthCm ?? bayWidthCm;
    const refNext =
      vehicles.find((v) => v.slug === (savedBay?.neighborSlug ?? neighborSlug)) ?? neighborCar;
    const refExit = savedBay?.exitPresetId ?? exitPresetId;
    const items = weeklyMovers
      .map((m) => {
        const spec = vehicles.find((v) => v.slug === m.slug);
        if (!spec) return null;
        const c = computeClearance({
          bayWidthCm: refBay,
          myCar: spec,
          neighborCar: refNext,
          exitPresetId: refExit,
        });
        return { ...m, canExit: c.verdict === "ok" || c.verdict === "sliding", gap: Math.round(c.bodyGapCm) };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    return {
      refBay,
      refNextName: refNext.shortName,
      total: items.length,
      passing: items.filter((i) => i.canExit).length,
      items,
    };
  }, [savedBay, bayWidthCm, neighborSlug, exitPresetId, weeklyMovers, vehicles, neighborCar]);

  const activeQuote = quoteMap[myCar.slug];
  const gapDisplay = Math.round(clearance.bodyGapCm);
  const noteHref = `/note?bay=${bayWidthCm}&car=${myCar.slug}&next=${neighborCar.slug}&exit=${exitPresetId}&shift=${neighborShiftCm}`;
  const isContactNow = clearance.willHitNeighbor && openRatio >= 0.94;

  return (
    <div className="door-scene-root">
      {/* Verifiable empty / slow / error UI states */}
      {statusMode === "empty" && (
        <div className="status-banner status-empty" role="status">
          <span>{UI_MESSAGES.empty(weekStart)}</span>
          <Link href="/" className="genrank-link">
            전체 보기
          </Link>
        </div>
      )}
      {statusMode === "slow" && (
        <div className="status-banner status-slow" role="status">
          <span>{UI_MESSAGES.slow}</span>
        </div>
      )}
      {statusMode === "error" && (
        <div className="status-banner status-error" role="alert">
          <span>{UI_MESSAGES.error(weekStart)}</span>
        </div>
      )}

      {/* Asphalt Top-Down Single-Object Interactive Stage */}
      <div className={`asphalt-frame${isShaking ? " impact-shake" : ""}`}>
        <svg
          ref={svgRef}
          className="asphalt-svg"
          viewBox="0 0 360 264"
          role="img"
          aria-label={`${bayWidthCm}cm 주차칸에서 ${neighborCar.shortName} 옆에 선 ${myCar.shortName} 차 문 열림 시뮬레이션. 차 사이 간격 ${gapDisplay}cm`}
        >
          {/* Weathered asphalt ground */}
          <rect x="0" y="0" width="360" height="264" fill="#24272C" />
          {/* Subtle parking concrete expansion joint */}
          <line x1="0" y1="132" x2="360" y2="132" stroke="rgba(255,255,255,0.04)" strokeWidth="1" />

          {/* Worn chalk white parking line separating left bay and my bay */}
          <line
            x1={chalkLineX}
            y1="14"
            x2={chalkLineX}
            y2="250"
            stroke="#F2EFE6"
            strokeWidth="5"
            strokeOpacity="0.88"
            strokeLinecap="round"
          />
          <text
            x={chalkLineX}
            y="11"
            textAnchor="middle"
            fill="rgba(242,239,230,0.62)"
            fontSize="8.5"
            fontWeight="600"
          >
            주차선
          </text>

          {/* Top chalk measurement bar between the two car bodies */}
          <g>
            <line
              x1={neighborRightX + 2}
              y1="30"
              x2={myCarX - 2}
              y2="30"
              stroke={clearance.verdict === "stuck" ? "#F08C6E" : "#F3F0E6"}
              strokeWidth="1.5"
              strokeDasharray="3 2"
            />
            <line x1={neighborRightX + 2} y1="24" x2={neighborRightX + 2} y2="36" stroke="#F3F0E6" strokeWidth="1.5" />
            <line x1={myCarX - 2} y1="24" x2={myCarX - 2} y2="36" stroke="#F3F0E6" strokeWidth="1.5" />
            <rect
              x={gapCenterX - 28}
              y="17"
              width="56"
              height="22"
              rx="4"
              fill="#181A1E"
              stroke={clearance.verdict === "stuck" ? "#D94E28" : "#F3F0E6"}
              strokeWidth="1.2"
            />
            <text
              x={gapCenterX}
              y="32"
              textAnchor="middle"
              fill="#F3F0E6"
              fontSize="12"
              fontWeight="800"
              className="tnum"
            >
              {gapDisplay}cm
            </text>
          </g>

          {/* LEFT NEIGHBOR CAR (Horizontally Draggable!) */}
          <g
            onPointerDown={handleNeighborPointerDown}
            onPointerMove={handleNeighborPointerMove}
            onPointerUp={handleNeighborPointerUp}
            style={{ cursor: "ew-resize" }}
          >
            {/* Body */}
            <rect
              x={neighborLeftX}
              y="36"
              width={neighborWidthPx}
              height="196"
              rx="18"
              fill="#4A5059"
              stroke="#6E7580"
              strokeWidth="1.5"
            />
            {/* Windshield & roof silhouette */}
            <rect
              x={neighborLeftX + 12}
              y="66"
              width={neighborWidthPx - 24}
              height="120"
              rx="10"
              fill="#3A3F47"
            />
            <path
              d={`M ${neighborLeftX + 16} 76 Q ${neighborLeftX + neighborWidthPx / 2} 66 ${neighborRightX - 16} 76 L ${neighborRightX - 20} 96 L ${neighborLeftX + 20} 96 Z`}
              fill="#2B3038"
            />
            {/* Right side mirror */}
            <rect x={neighborRightX - 1} y="76" width="9" height="14" rx="3" fill="#5D6470" />

            {/* Neighbor label */}
            <text
              x={Math.max(8, neighborRightX - 10)}
              y="130"
              textAnchor="end"
              fill="#F3F0E6"
              fontSize="10.5"
              fontWeight="700"
            >
              옆 차
            </text>
            <text
              x={Math.max(8, neighborRightX - 10)}
              y="145"
              textAnchor="end"
              fill="#D4D7DC"
              fontSize="11.5"
              fontWeight="800"
            >
              {neighborCar.shortName}
            </text>
            <text
              x={Math.max(8, neighborRightX - 10)}
              y="160"
              textAnchor="end"
              fill="#9AA1AD"
              fontSize="9"
              className="tnum"
            >
              폭 {neighborCar.width_mm}mm
            </text>

            {/* Tactile drag grip cue */}
            <rect
              x={neighborRightX - 24}
              y="186"
              width="20"
              height="32"
              rx="5"
              fill="rgba(243,240,230,0.12)"
              stroke="rgba(243,240,230,0.38)"
              strokeWidth="1"
            />
            <text
              x={neighborRightX - 14}
              y="206"
              textAnchor="middle"
              fill="#F3F0E6"
              fontSize="11"
              fontWeight="700"
            >
              ↔
            </text>
          </g>

          {/* MY CAR (Right Side) */}
          <g>
            <rect
              x={myCarX}
              y="36"
              width="124"
              height="196"
              rx="18"
              fill="#E5E1D6"
              stroke="#B7B1A3"
              strokeWidth="1.5"
            />
            {/* Cabin roof */}
            <rect x={myCarX + 14} y="66" width="96" height="120" rx="10" fill="#D5D0C3" />
            {/* Front windshield */}
            <path
              d={`M ${myCarX + 18} 76 Q ${myCarX + 62} 66 ${myCarX + 106} 76 L ${myCarX + 102} 96 L ${myCarX + 22} 96 Z`}
              fill="#353B45"
            />
            {/* Side mirror */}
            <rect x={myCarX - 8} y="76" width="9" height="14" rx="3" fill="#CFCAC0" />
            {/* Label */}
            <text x={myCarX + 18} y="128" fill="#181A1E" fontSize="10" fontWeight="700">
              내 차 ({isRearDoor ? "2열" : "운전석"})
            </text>
            <text x={myCarX + 18} y="145" fill="#181A1E" fontSize="12.5" fontWeight="800">
              {myCar.shortName}
            </text>
            <text x={myCarX + 18} y="160" fill="#545963" fontSize="9.2" className="tnum">
              폭 {myCar.width_mm}mm
            </text>
          </g>

          {/* EXIT ACTOR SILHOUETTE (Infant carseat 44cm OR Adult torso) */}
          {exitProgress > 0 && (
            <g
              style={{
                transition: "transform 280ms cubic-bezier(0.22, 1, 0.36, 1)",
              }}
              transform={`translate(${actorX}, ${actorY}) ${
                clearance.verdict === "squeeze" ? "rotate(68)" : ""
              }`}
            >
              {activePreset.id === "carseat" ? (
                <g>
                  <rect
                    x={-actorWidthPx / 2}
                    y="-16"
                    width={actorWidthPx}
                    height="32"
                    rx="11"
                    fill={
                      clearance.verdict === "stuck"
                        ? "rgba(217,78,40,0.88)"
                        : "rgba(28,107,72,0.88)"
                    }
                    stroke="#FFFDF6"
                    strokeWidth="1.5"
                  />
                  {/* Carseat carry handle arc */}
                  <line
                    x1={-actorWidthPx / 2 + 5}
                    y1="0"
                    x2={actorWidthPx / 2 - 5}
                    y2="0"
                    stroke="#FFFDF6"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <rect x="-32" y="-33" width="64" height="14" rx="3" fill="#181A1E" fillOpacity="0.92" />
                  <text
                    x="0"
                    y="-23"
                    textAnchor="middle"
                    fill="#F3F0E6"
                    fontSize="8.5"
                    fontWeight="700"
                  >
                    카시트 44cm
                  </text>
                </g>
              ) : (
                <g>
                  {/* Top-down shoulders & head */}
                  <ellipse
                    cx="0"
                    cy="0"
                    rx={actorWidthPx / 2}
                    ry="11"
                    fill={
                      clearance.verdict === "stuck"
                        ? "rgba(217,78,40,0.9)"
                        : clearance.verdict === "squeeze"
                        ? "rgba(229,169,28,0.92)"
                        : "rgba(28,107,72,0.9)"
                    }
                    stroke="#FFFDF6"
                    strokeWidth="1.4"
                  />
                  <circle cx="0" cy="0" r="7" fill="#FFFDF6" />
                </g>
              )}
            </g>
          )}

          {/* THE CAR DOOR (Either Swing Hinge OR Rear Sliding Rail) */}
          {clearance.isSlidingDoor ? (
            <g
              onPointerDown={handleDoorPointerDown}
              onPointerMove={handleDoorPointerMove}
              onPointerUp={handleDoorPointerUp}
              onKeyDown={handleDoorKeyDown}
              tabIndex={0}
              role="slider"
              aria-label="슬라이딩 도어 열기"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(openRatio * 100)}
              style={{ cursor: "ns-resize", outline: "none" }}
            >
              {/* Slide rail */}
              <line
                x1={myCarX - 3}
                y1={hingeY}
                x2={myCarX - 3}
                y2={hingeY + 118}
                stroke="rgba(28,107,72,0.55)"
                strokeWidth="3"
                strokeDasharray="4 3"
              />
              {/* Sliding door panel */}
              <rect
                x={myCarX - 7}
                y={hingeY + slideOffsetY}
                width="7"
                height="56"
                rx="3"
                fill="#1C6B48"
                stroke="#FFFDF6"
                strokeWidth="1.2"
              />
              {/* Pulsing handle */}
              <circle
                cx={myCarX - 4}
                cy={hingeY + slideOffsetY + 28}
                r="10"
                fill="none"
                stroke="#43C58A"
                strokeWidth="1.5"
                className="handle-pulse"
              />
              <circle
                cx={myCarX - 4}
                cy={hingeY + slideOffsetY + 28}
                r="6"
                fill="#1C6B48"
                stroke="#FFFDF6"
                strokeWidth="1.5"
              />
              {/* Sliding reversal badge */}
              <rect
                x={Math.max(8, gapCenterX - 50)}
                y="214"
                width="100"
                height="22"
                rx="4"
                fill="#1C6B48"
              />
              <text
                x={Math.max(58, gapCenterX)}
                y="229"
                textAnchor="middle"
                fill="#FFFDF6"
                fontSize="9.5"
                fontWeight="800"
              >
                슬라이딩 · 문콕 없음
              </text>
            </g>
          ) : (
            <g
              onPointerDown={handleDoorPointerDown}
              onPointerMove={handleDoorPointerMove}
              onPointerUp={handleDoorPointerUp}
              onKeyDown={handleDoorKeyDown}
              tabIndex={0}
              role="slider"
              aria-label="차 문 손잡이 드래그로 열기"
              aria-valuemin={0}
              aria-valuemax={clearance.maxAngleDeg}
              aria-valuenow={Math.round(openRatio * clearance.maxAngleDeg)}
              style={{ cursor: "grab", outline: "none" }}
            >
              {/* Swing arc guide */}
              <path
                d={`M ${myCarX} ${hingeY + doorVisualLen} A ${doorVisualLen} ${doorVisualLen} 0 0 1 ${
                  myCarX - Math.sin(visualMaxAngleRad) * doorVisualLen
                } ${hingeY + Math.cos(visualMaxAngleRad) * doorVisualLen}`}
                fill="none"
                stroke="rgba(217,78,40,0.45)"
                strokeWidth="1.5"
                strokeDasharray="3 3"
              />

              {/* Door body panel (thick terracotta line from hinge to tip) */}
              <line
                x1={myCarX}
                y1={hingeY}
                x2={doorTipX}
                y2={doorTipY}
                stroke="#D94E28"
                strokeWidth="8"
                strokeLinecap="round"
              />
              <line
                x1={myCarX}
                y1={hingeY}
                x2={doorTipX}
                y2={doorTipY}
                stroke="#FFFDF6"
                strokeWidth="1.4"
                strokeOpacity="0.55"
                strokeLinecap="round"
              />
              {/* Hinge pin */}
              <circle cx={myCarX} cy={hingeY} r="4.5" fill="#181A1E" stroke="#F3F0E6" strokeWidth="1.5" />

              {/* Large invisible hit target + pulsing handle on door tip */}
              <circle cx={doorTipX} cy={doorTipY} r="22" fill="transparent" />
              {openRatio < 0.92 && (
                <circle
                  cx={doorTipX}
                  cy={doorTipY}
                  r="11"
                  fill="none"
                  stroke="#F08C6E"
                  strokeWidth="1.8"
                  className="handle-pulse"
                />
              )}
              <circle
                cx={doorTipX}
                cy={doorTipY}
                r="7.5"
                fill="#D94E28"
                stroke="#FFFDF6"
                strokeWidth="2"
              />

              {/* "쿵!" collision stamp only on true physical contact */}
              {(isContactNow || (hasImpacted && openRatio > 0.85)) && clearance.willHitNeighbor && (
                <g transform={`translate(${Math.max(24, doorTipX - 4)}, ${doorTipY})`}>
                  <circle cx="0" cy="0" r="17" fill="#D94E28" stroke="#FFFDF6" strokeWidth="2" />
                  <text
                    x="0"
                    y="5"
                    textAnchor="middle"
                    fill="#FFFDF6"
                    fontSize="13"
                    fontWeight="900"
                  >
                    쿵
                  </text>
                </g>
              )}
            </g>
          )}
        </svg>

        {/* Stage bottom bar: 1-tap open/close + sensor button + neighbor shift hint */}
        <div className="stage-toolbar">
          <div className="stage-btn-group">
            <button
              type="button"
              className="stage-btn"
              onClick={() => {
                userInteractedRef.current = true;
                if (openRatio > 0.8) {
                  setOpenRatio(0);
                  setExitProgress(0);
                } else {
                  setOpenRatio(1);
                  setExitProgress(1);
                  if (clearance.willHitNeighbor) {
                    triggerImpact(true);
                  }
                }
              }}
            >
              {openRatio > 0.8 ? "문 닫기" : "문 끝까지 열기"}
            </button>

            <button
              type="button"
              className={`stage-btn${sensorActive ? " active" : ""}`}
              onClick={toggleSensorMode}
            >
              {sensorActive ? "센서 끄기" : "폰을 문처럼 돌려보기"}
            </button>
          </div>

          <span className="tnum" style={{ opacity: 0.82 }}>
            {neighborShiftCm === 0
              ? "옆 차를 좌우로 밀어볼 수 있어요"
              : neighborShiftCm > 0
              ? `옆 차 ${neighborShiftCm}cm 치우침`
              : `옆 차 ${Math.abs(neighborShiftCm)}cm 여유`}
          </span>
        </div>
      </div>

      {sensorMsg && (
        <p className="sensor-msg" role="status">
          {sensorMsg}
        </p>
      )}

      {/* Verdict Strip */}
      <div className={`verdict-strip verdict-${clearance.verdict}`} aria-live="polite">
        <p className="verdict-headline tnum">{clearance.verdictHeadline}</p>
        <p className="verdict-detail">{clearance.verdictDetail}</p>
        <p className="verdict-caveat tnum">
          {clearance.isSlidingDoor
            ? `차체 사이 순수 간격 ${clearance.bodyGapCm}cm · ${clearance.slidingSideNote ?? "두 차가 칸 중앙에 섰을 때 기준"}`
            : `차체 사이 간격 ${clearance.bodyGapCm}cm · 문 길이 ${clearance.doorLengthCm}cm 가정, 약 ${clearance.maxAngleDeg}° · 문 두께·체형 곡률 단순화`}
        </p>
      </div>

      {/* Natural 1-Sentence Korean Mad-Libs Control (No form grid!) */}
      <section className="madlibs-box" aria-label="주차 조건 바꾸기">
        <p className="madlibs-sentence">
          우리 칸은
          <span className="bay-stepper">
            <button
              type="button"
              className="bay-step-btn"
              aria-label="주차칸 5cm 좁히기"
              onClick={() => handleSelectChange(() => setBayWidthCm((w) => clampBayWidth(w - 5)))}
            >
              −
            </button>
            <input
              type="number"
              inputMode="numeric"
              min={200}
              max={300}
              step={1}
              aria-label="우리 집 주차칸 폭(cm)"
              className="bay-input"
              value={bayWidthCm}
              onChange={(e) => {
                const n = Number(e.target.value);
                if (Number.isFinite(n)) setBayWidthCm(n);
              }}
              onBlur={() => setBayWidthCm((w) => clampBayWidth(w))}
            />
            <button
              type="button"
              className="bay-step-btn"
              aria-label="주차칸 5cm 넓히기"
              onClick={() => handleSelectChange(() => setBayWidthCm((w) => clampBayWidth(w + 5)))}
            >
              +
            </button>
          </span>
          cm, 옆엔
          <span className="inline-pill">
            <select
              className="inline-select"
              aria-label="옆 칸 주차된 차 선택"
              value={neighborSlug}
              onChange={(e) => handleSelectChange(() => setNeighborSlug(e.target.value))}
            >
              {vehicles.map((v) => (
                <option key={v.slug} value={v.slug}>
                  {v.shortName} ({v.width_mm}mm)
                </option>
              ))}
            </select>
          </span>
          , 나는
          <span className="inline-pill">
            <select
              className="inline-select"
              aria-label="AI 추천 내 차 선택"
              value={carSlug}
              onChange={(e) => handleSelectChange(() => setCarSlug(e.target.value))}
            >
              {vehicles.map((v) => (
                <option key={v.slug} value={v.slug}>
                  {v.shortName} ({v.width_mm}mm)
                </option>
              ))}
            </select>
          </span>
          에서
          <span className="inline-pill">
            <select
              className="inline-select"
              aria-label="내리는 상황 선택"
              value={exitPresetId}
              onChange={(e) => handleSelectChange(() => setExitPresetId(e.target.value as ExitPresetId))}
            >
              {EXIT_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.sentenceLabel}
                </option>
              ))}
            </select>
          </span>
          {exitPresetId === "carseat" ? "를 들고 내려요." : " 내려요."}
        </p>

        {/* One-tap real Korean parking-bay presets + neighbor-shift nudge */}
        <div className="preset-chips">
          {[
            { cm: 230, label: "230cm 구축" },
            { cm: 250, label: "250cm 신축" },
            { cm: 260, label: "260cm 확장" },
          ].map((b) => (
            <button
              key={b.cm}
              type="button"
              className={`preset-chip tnum${bayWidthCm === b.cm ? " active" : ""}`}
              onClick={() => handleSelectChange(() => setBayWidthCm(b.cm))}
            >
              {b.label}
            </button>
          ))}
          <button
            type="button"
            className={`preset-chip tnum${neighborShiftCm === 10 ? " active" : ""}`}
            onClick={() =>
              handleSelectChange(() => setNeighborShiftCm((s) => (s === 10 ? 0 : 10)))
            }
          >
            {neighborShiftCm === 10 ? "옆 차 중앙으로" : "옆 차 +10cm 치우침"}
          </button>
          {neighborShiftCm !== 0 && neighborShiftCm !== 10 && (
            <button
              type="button"
              className="preset-chip"
              onClick={() => handleSelectChange(() => setNeighborShiftCm(0))}
            >
              치우침 초기화
            </button>
          )}
        </div>
      </section>

      {/* Verbatim GenRank AI Quote + Direct Source Attribution */}
      {activeQuote && (
        <div className="quote-strip">
          <p className="quote-text">“{activeQuote.quote}”</p>
          <p className="quote-meta">
            <span>
              {activeQuote.model_label} · <span className="tnum">{activeQuote.week_start}</span> 기준
            </span>
            <a
              href={`https://www.genrank.com/ko-kr/questions/${encodeURIComponent(
                activeQuote.question_slug
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="genrank-link"
            >
              GenRank 원문 보기 ↗
            </a>
          </p>
        </div>
      )}

      {/* Action Row: Shareable Test-Drive Note + Save My Bay + Car Detail */}
      <div className="action-row">
        <Link href={noteHref} className="btn-primary">
          시승 쪽지 만들기
        </Link>
        <button type="button" className="btn-secondary" onClick={handleSaveMyBay}>
          우리 집 칸 저장
        </button>
        {!compactHeader && (
          <Link href={`/cars/${myCar.slug}`} className="btn-secondary">
            {myCar.shortName} 제원·기계식
          </Link>
        )}
      </div>

      {saveToast && (
        <p className="sensor-msg" role="status">
          {saveToast}
        </p>
      )}

      {/* Weekly Return Loop: Shows newly risen GenRank cars tested against user's bay */}
      {!compactHeader && moverFitInfo.total > 0 && (
        <div className="weekly-return-bar">
          <strong className="tnum">
            {savedBay
              ? `저장한 ${moverFitInfo.refBay}cm 칸 기준`
              : `이번 주(${weekStart}) 순위 오른 AI 추천 차`}{" "}
            {moverFitInfo.total}대 중 {moverFitInfo.passing}대는 바로 내릴 수 있어요
          </strong>
          <div className="mover-chips">
            {moverFitInfo.items.map((m) => (
              <button
                key={m.slug}
                type="button"
                className={`preset-chip tnum${carSlug === m.slug ? " active" : ""}`}
                onClick={() => handleSelectChange(() => setCarSlug(m.slug))}
              >
                {m.shortName} ({m.gap}cm · #{m.category_rank})
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
