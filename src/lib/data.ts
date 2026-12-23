import vehiclesRaw from "@/data/vehicles.json";
import snapshotRaw from "@/data/genrank-snapshot.json";
import type { VehicleSpec } from "@/lib/clearance";

export interface VehicleQuote {
  question_slug: string;
  question_text: string;
  model_id: string;
  model_label: string;
  quote: string;
  week_start: string;
}

export interface VehicleSnapshotInfo {
  slug: string;
  mentions: number;
  question_count: number;
  question_slugs: string[];
  category_rank: number | null;
  previous_rank: number | null;
  score: number | null;
  genrank_entity_slug: string | null;
  quotes: VehicleQuote[];
}

export interface ParkingPraiseRow {
  question_slug: string;
  question_text: string;
  model_id: string;
  model_label: string;
  quote: string;
  recommended_cars: string[];
  exceeding_cars: { slug: string; name: string; reasons: string[] }[];
  exceeds_old_medium: boolean;
  mentions_mechanical: boolean;
  week_start: string;
}

export interface QuestionSummary {
  slug: string;
  text: string;
  week_start: string;
  response_count: number;
  cars: { slug: string; mentions: number; bestRank: number }[];
}

export interface GenRankSnapshot {
  generated_at: string;
  run_id: string;
  week_start: string;
  previous_week: string | null;
  available_weeks: string[];
  source_category: string;
  stats: {
    questions_count: number;
    total_answers: number;
    verified_vehicles_count: number;
    mech_mention_answers: number;
    bay230_mention_answers: number;
    curb_weight_mention_answers: number;
    parking_praise_total: number;
    parking_praise_exceeding: number;
  };
  weekly_movers: {
    slug: string;
    mentions: number;
    category_rank: number | null;
    previous_rank: number | null;
  }[];
  parking_praise_audit: ParkingPraiseRow[];
  questions: QuestionSummary[];
  vehicles: Record<string, VehicleSnapshotInfo>;
}

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://naerilsu.vercel.app";

export const BODY_STANDARDS = vehiclesRaw.body_standards;
export const SPECS_CHECKED_AT = vehiclesRaw.checked_at;
export const SPECS_NOTES = vehiclesRaw.notes;

export const ALL_VEHICLES: VehicleSpec[] = vehiclesRaw.vehicles as VehicleSpec[];
export const SNAPSHOT: GenRankSnapshot = snapshotRaw as unknown as GenRankSnapshot;

export function getPublishedVehicles(): VehicleSpec[] {
  // Only publish vehicles with verified specs AND real GenRank mentions
  return ALL_VEHICLES.filter((v) => {
    const info = SNAPSHOT.vehicles[v.slug];
    return info && info.mentions > 0;
  }).sort((a, b) => {
    const ia = SNAPSHOT.vehicles[a.slug];
    const ib = SNAPSHOT.vehicles[b.slug];
    const ra = ia?.category_rank ?? 999;
    const rb = ib?.category_rank ?? 999;
    if (ra !== rb) return ra - rb;
    return (ib?.mentions ?? 0) - (ia?.mentions ?? 0);
  });
}

export function getVehicleBySlug(slug: string | null | undefined): VehicleSpec | undefined {
  if (!slug) return undefined;
  return ALL_VEHICLES.find((v) => v.slug === slug);
}

export function getVehicleInfo(slug: string): VehicleSnapshotInfo | undefined {
  return SNAPSHOT.vehicles[slug];
}

export function getQuestionBySlug(slug: string): QuestionSummary | undefined {
  return SNAPSHOT.questions.find((q) => q.slug === slug);
}

export function genrankQuestionUrl(questionSlug: string): string {
  return `https://www.genrank.com/ko-kr/questions/${encodeURIComponent(questionSlug)}`;
}

export function genrankCategoryUrl(): string {
  return "https://www.genrank.com/ko-kr/categories/products-vehicles";
}
