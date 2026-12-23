#!/usr/bin/env node
/**
 * Weekly GenRank.com v2 sync pipeline for 《내릴 수는 있어요?》
 * - Checks /runs?language=ko for the latest completed run
 * - Fetches /categories/products-vehicles/rankings?language=ko&limit=80
 * - Fetches 28 pure-car questions via bulk /questions/results?language=ko&slugs=...
 * - Respects 429 Retry-After + exponential backoff
 * - Uses strict heading-scoped attribution so every row in parking_praise_audit
 *   maps ONLY to the exact car(s) the AI actually praised for parking convenience.
 * - Validates output before atomically writing src/data/genrank-snapshot.json
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const ENV_PATH = path.join(ROOT, ".env.local");
const VEHICLES_PATH = path.join(ROOT, "src/data/vehicles.json");
const SNAPSHOT_PATH = path.join(ROOT, "src/data/genrank-snapshot.json");

function loadApiKey() {
  if (process.env.GENRANK_API_KEY) return process.env.GENRANK_API_KEY.trim();
  if (fs.existsSync(ENV_PATH)) {
    for (const rawLine of fs.readFileSync(ENV_PATH, "utf8").replace(/^\uFEFF/, "").split(/\r?\n/)) {
      const line = rawLine.trim();
      if (line.startsWith("GENRANK_API_KEY=")) {
        return line.split("=", 2)[1].trim().replace(/^['"]|['"]$/g, "");
      }
    }
  }
  throw new Error("GENRANK_API_KEY is not set in environment or .env.local");
}

const API_KEY = loadApiKey();
const BASE_URL = "https://www.genrank.com/api/v2";

const CAR_QUESTION_SLUGS = [
  "electric-cars-offer-value-money-ko",
  "suvs-offer-value-price-ko",
  "vehicles-cars-choose-general",
  "vehicles-suvs-best-general",
  "sedans-offer-value-money-ko",
  "vehicles-cars-best-general",
  "vehicles-suvs-best-general-3",
  "cars-first-time-buyers-ko",
  "vehicles-best-general",
  "vehicles-best-general-3",
  "electric-cars-long-distance-driving-ko",
  "vehicles-cars-best-general-2",
  "vehicles-suvs-best-general-2",
  "vehicles-ev-best-general",
  "vehicles-ev-best-general-2",
  "vehicles-ev-best-general-3",
  "vehicles-ev-best-general-4",
  "suvs-families-ko",
  "vehicles-cars-best-general-3",
  "vehicles-suvs-best-general-5",
  "vehicles-cars-best-general-4",
  "vehicles-suvs-best-general-4",
  "electric-vehicles-offer-overall-value-ko",
  "vehicles-families-ko",
  "electric-vehicles-ko",
  "sedans-buy-ko",
  "suvs-crossovers-ko",
  "vehicles-best-general-2",
];

async function fetchJson(endpoint, attempt = 0) {
  const res = await fetch(`${BASE_URL}${endpoint}`, {
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      Accept: "application/json",
      "User-Agent": "Naerilsu-Sync/1.0 (+https://www.genrank.com)",
    },
    signal: AbortSignal.timeout(25000),
  });
  if ((res.status === 429 || res.status >= 500) && attempt < 4) {
    const retryAfter = Number(res.headers.get("Retry-After") || "0");
    const delayMs = retryAfter > 0 && retryAfter <= 15 ? retryAfter * 1000 : 1500 * (attempt + 1);
    await new Promise((r) => setTimeout(r, delayMs));
    return fetchJson(endpoint, attempt + 1);
  }
  if (!res.ok) {
    throw new Error(`GenRank API ${endpoint} failed with HTTP ${res.status}`);
  }
  return res.json();
}

function cleanSnippet(text, matchIdx, matchLen) {
  const start = Math.max(0, text.lastIndexOf("\n", matchIdx) + 1);
  let end = text.indexOf("\n", matchIdx + matchLen);
  if (end === -1) end = text.length;
  let line = text
    .slice(start, end)
    .replace(/\[[^\]]+\]\([^)]+\)/g, "")
    .replace(/\[강조 표시 (시작|끝)\]/g, "")
    .replace(/\*\*/g, "")
    .replace(/^[-*#\s]+/, "")
    .trim();
  if (line.length > 150) {
    const rel = Math.max(0, matchIdx - start);
    const s = Math.max(0, rel - 45);
    line = (s > 0 ? "…" : "") + line.slice(s, s + 145).trim() + "…";
  }
  return line;
}

/**
 * Find ALL distinct verified vehicles mentioned in a text string, preferring longer aliases
 * so "기아 레이 EV" does not double-match "기아 레이", and "현대 캐스퍼 일렉트릭" does not
 * double-match "현대 캐스퍼".
 */
function findVehiclesInText(text, vehicles) {
  let working = text.toLowerCase();
  const pairs = [];
  for (const v of vehicles) {
    for (const alias of v.aliases) {
      pairs.push([alias.toLowerCase(), v]);
    }
  }
  pairs.sort((a, b) => b[0].length - a[0].length);

  const found = [];
  const seen = new Set();
  for (const [alias, v] of pairs) {
    if (seen.has(v.slug)) continue;
    // Guard short Korean aliases like "레이" against words like "브레이크/플레이/트레이"
    const idx = working.indexOf(alias);
    if (idx !== -1) {
      if (alias === "레이" || alias === "모닝" || alias === "코나" || alias === "베뉴") {
        const before = idx > 0 ? working[idx - 1] : " ";
        const after = idx + alias.length < working.length ? working[idx + alias.length] : " ";
        if (/[가-힣a-z0-9]/.test(before)) continue;
        if (alias === "레이" && /[스서터더드]/.test(after)) continue;
      }
      found.push(v);
      seen.add(v.slug);
      // Mask matched span so shorter sub-aliases (e.g. "캐스퍼" inside "캐스퍼 일렉트릭") don't re-match
      working = working.slice(0, idx) + " ".repeat(alias.length) + working.slice(idx + alias.length);
    }
  }
  return found;
}

function matchSingleVehicle(name, vehicles) {
  const found = findVehiclesInText(name, vehicles);
  return found[0] || null;
}

function exceedsOldMedium(v) {
  const reasons = [];
  if (v.length_mm > 5050) reasons.push(`전장 ${v.length_mm.toLocaleString()}mm (>5,050)`);
  if (v.width_mm > 1900) reasons.push(`전폭 ${v.width_mm.toLocaleString()}mm (>1,900)`);
  if (v.height_min_mm > 1550) reasons.push(`전고 ${v.height_min_mm.toLocaleString()}mm (>1,550)`);
  if (v.weight_min_kg > 1850) reasons.push(`공차중량 ${v.weight_min_kg.toLocaleString()}kg+ (>1,850)`);
  return reasons;
}

const POSITIVE_PARKING_PAT =
  /(주차[^\n.!?]{0,22}(편|유리|수월|용이|좋|부담이\s*적|스트레스[^\n.!?]{0,8}적|강점|쉬))|(좁은\s*(골목|주차)[^\n.!?]{0,20}(편|유리|수월|용이|안전|부담이\s*적))|(기계식\s*주차장[^\n.!?]{0,25}(부담이\s*적|스트레스|편|유리))|(주차\s*편의[^\n.!?]{0,25}(우선|중시|좋|우수|뛰어))/;
const NEGATIVE_OR_GENERIC_PAT =
  /(주차[^\n.!?]{0,16}(부담(?!이\s*적)|어렵|불편|힘들|주의|제한|미리\s*재))|(후방\s*카메라|후방\s*센서|주차\s*보조|원격\s*스마트\s*주차)/;

async function main() {
  const force = process.argv.includes("--force");
  const vehiclesJson = JSON.parse(fs.readFileSync(VEHICLES_PATH, "utf8"));
  const vehicles = vehiclesJson.vehicles;

  const runsData = await fetchJson("/runs?language=ko");
  const completedRuns = (runsData.runs || []).filter((r) => r.status === "completed");
  const latestRun = completedRuns[0];
  if (!latestRun) throw new Error("No completed ko run found");

  if (!force && fs.existsSync(SNAPSHOT_PATH)) {
    const existing = JSON.parse(fs.readFileSync(SNAPSHOT_PATH, "utf8"));
    if (existing.run_id === latestRun.id && existing.week_start === latestRun.week_start) {
      console.log(`Snapshot already up to date for week ${latestRun.week_start} (${latestRun.id}).`);
      return;
    }
  }

  console.log(`Syncing GenRank week ${latestRun.week_start} (${latestRun.id})...`);
  const rankingsData = await fetchJson("/categories/products-vehicles/rankings?language=ko&limit=80");

  const rawQuestions = [];
  for (let i = 0; i < CAR_QUESTION_SLUGS.length; i += 10) {
    const batch = CAR_QUESTION_SLUGS.slice(i, i + 10);
    const bulk = await fetchJson(`/questions/results?language=ko&slugs=${encodeURIComponent(batch.join(","))}`);
    rawQuestions.push(...(bulk.results || []));
  }

  const rankingMap = new Map();
  for (const r of rankingsData.rankings || []) {
    const v = matchSingleVehicle(r.name, vehicles);
    if (v && !rankingMap.has(v.slug)) {
      rankingMap.set(v.slug, {
        category_rank: r.rank,
        previous_rank: r.previous_rank,
        score: r.score,
        genrank_entity_slug: r.slug,
        genrank_entity_name: r.name,
      });
    }
  }

  const perVehicle = new Map();
  for (const v of vehicles) {
    perVehicle.set(v.slug, {
      slug: v.slug,
      mentions: 0,
      questionSlugs: new Set(),
      rankInfo: rankingMap.get(v.slug) || null,
      quotes: [],
    });
  }

  let totalAnswers = 0;
  let mechMentionAnswers = 0;
  let bay230MentionAnswers = 0;
  let curbWeightMentionAnswers = 0;
  const parkingPraiseRows = [];
  const questionSummaries = [];

  for (const qRes of rawQuestions) {
    const qSlug = qRes.question.slug;
    const qText = qRes.question.text;
    const qWeek = qRes.week_start || latestRun.week_start;
    const responses = qRes.responses || [];
    const qCars = new Map();

    for (const resp of responses) {
      totalAnswers += 1;
      const txt = resp.response_text || "";
      const modelId = resp.model_id || "unknown";
      const modelShort = modelId.split("/").pop();

      if (/기계식|주차타워|주차\s*타워/.test(txt)) mechMentionAnswers += 1;
      if (/문콕|2\.3\s*m|230\s*cm|2300\s*mm|주차\s*구획|확장형\s*주차/.test(txt)) bay230MentionAnswers += 1;
      if (/공차\s*중량|차량\s*중량|1,?850\s*kg|2,?200\s*kg/.test(txt)) curbWeightMentionAnswers += 1;

      const matchedInResp = new Map();
      for (const ent of resp.entities || []) {
        const v = matchSingleVehicle(ent.name || "", vehicles);
        if (v && !matchedInResp.has(v.slug)) {
          matchedInResp.set(v.slug, { vehicle: v, rank: ent.rank || 99 });
        }
      }

      for (const [slug, { vehicle, rank }] of matchedInResp.entries()) {
        const pv = perVehicle.get(slug);
        pv.mentions += 1;
        pv.questionSlugs.add(qSlug);
        const cur = qCars.get(slug) || { slug, mentions: 0, bestRank: 99 };
        cur.mentions += 1;
        cur.bestRank = Math.min(cur.bestRank, rank);
        qCars.set(slug, cur);

        if (pv.quotes.length < 3) {
          for (const alias of [vehicle.name, vehicle.shortName, ...vehicle.aliases]) {
            let searchFrom = 0;
            while (searchFrom < txt.length) {
              const idx = txt.indexOf(alias, searchFrom);
              if (idx === -1) break;
              const snippet = cleanSnippet(txt, idx, alias.length);
              // Prefer full recommendation sentences (>=38 chars), skipping short numbered headings
              if (snippet.length >= 38 && !/^\d+\.\s*[^.]{0,30}$/.test(snippet) && !pv.quotes.some((x) => x.quote === snippet)) {
                pv.quotes.push({
                  question_slug: qSlug,
                  question_text: qText,
                  model_id: modelId,
                  model_label: modelShort,
                  quote: snippet,
                  week_start: qWeek,
                });
                break;
              }
              searchFrom = idx + alias.length;
            }
            if (pv.quotes.length >= 3) break;
          }
        }
      }

      // Strict section-scoped attribution for parking-convenience praise:
      // Track the nearest car named in the same sentence or preceding heading (up to 4 lines back).
      const lines = txt.split(/\r?\n/);
      let foundPraise = null;
      for (let li = 0; li < lines.length; li++) {
        const rawLine = lines[li];
        if (!POSITIVE_PARKING_PAT.test(rawLine) || NEGATIVE_OR_GENERIC_PAT.test(rawLine)) continue;

        // First: inspect the exact clause containing the parking match, then the full same line before looking back
        const sentences = rawLine.split(/(?<=[.!?])\s+|\s+(?=다만|반면|한편)/);
        const matchingSentence =
          sentences.find((s) => POSITIVE_PARKING_PAT.test(s)) || rawLine;

        let targetCars = findVehiclesInText(matchingSentence, vehicles);

        // If matching clause is "기아 모닝은 주차에 유리하고 기아 레이는 공간이 좋다", restrict to cars before the praise verb
        if (targetCars.length >= 2) {
          const mInSent = matchingSentence.match(POSITIVE_PARKING_PAT);
          if (mInSent && typeof mInSent.index === "number") {
            const beforeEnd = matchingSentence.slice(0, mInSent.index + mInSent[0].length);
            const narrower = findVehiclesInText(beforeEnd, vehicles);
            if (narrower.length > 0) targetCars = narrower;
          }
        }

        // Second: if the matching sentence didn't repeat the subject car, check the earlier part of the SAME line first!
        if (targetCars.length === 0) {
          targetCars = findVehiclesInText(rawLine, vehicles);
        }

        // Third: if still empty (e.g., indented bullet under a car heading), look back up to 5 lines
        if (targetCars.length === 0) {
          for (let back = 1; back <= 5 && li - back >= 0; back++) {
            const prev = lines[li - back].trim();
            if (!prev) continue;
            const prevCars = findVehiclesInText(prev, vehicles);
            if (prevCars.length > 0) {
              targetCars = prevCars;
              break;
            }
          }
        }

        if (targetCars.length === 0) continue;

        const exceeding = targetCars
          .map((v) => ({ slug: v.slug, name: v.name, reasons: exceedsOldMedium(v) }))
          .filter((x) => x.reasons.length > 0);

        const cleanLine = rawLine
          .replace(/\[[^\]]+\]\([^)]+\)/g, "")
          .replace(/\[강조 표시 (시작|끝)\]/g, "")
          .replace(/\*\*/g, "")
          .replace(/^[-*#\s]+/, "")
          .trim()
          .slice(0, 150);

        foundPraise = {
          question_slug: qSlug,
          question_text: qText,
          model_id: modelId,
          model_label: modelShort,
          quote: cleanLine,
          recommended_cars: targetCars.map((v) => v.name),
          exceeding_cars: exceeding,
          exceeds_old_medium: exceeding.length > 0,
          mentions_mechanical: /기계식|주차타워/.test(rawLine),
          week_start: qWeek,
        };
        break;
      }
      if (foundPraise) parkingPraiseRows.push(foundPraise);
    }

    questionSummaries.push({
      slug: qSlug,
      text: qText,
      week_start: qWeek,
      response_count: responses.length,
      cars: Array.from(qCars.values()).sort((a, b) => b.mentions - a.mentions || a.bestRank - b.bestRank),
    });
  }

  const vehiclesSnapshot = {};
  for (const [slug, pv] of perVehicle.entries()) {
    vehiclesSnapshot[slug] = {
      slug,
      mentions: pv.mentions,
      question_count: pv.questionSlugs.size,
      question_slugs: Array.from(pv.questionSlugs),
      category_rank: pv.rankInfo?.category_rank ?? null,
      previous_rank: pv.rankInfo?.previous_rank ?? null,
      score: pv.rankInfo?.score ?? null,
      genrank_entity_slug: pv.rankInfo?.genrank_entity_slug ?? null,
      quotes: pv.quotes,
    };
  }

  const exceedPraiseCount = parkingPraiseRows.filter((r) => r.exceeds_old_medium).length;
  const newlyRisen = Object.values(vehiclesSnapshot)
    .filter((v) => v.category_rank !== null && (v.previous_rank === null || v.category_rank < v.previous_rank))
    .sort((a, b) => (a.category_rank ?? 999) - (b.category_rank ?? 999))
    .slice(0, 6);

  const snapshot = {
    generated_at: new Date().toISOString(),
    run_id: latestRun.id,
    week_start: latestRun.week_start,
    previous_week: rankingsData.previous_week || null,
    available_weeks: completedRuns.slice(0, 6).map((r) => r.week_start),
    source_category: "products-vehicles",
    stats: {
      questions_count: questionSummaries.length,
      total_answers: totalAnswers,
      verified_vehicles_count: vehicles.length,
      mech_mention_answers: mechMentionAnswers,
      bay230_mention_answers: bay230MentionAnswers,
      curb_weight_mention_answers: curbWeightMentionAnswers,
      parking_praise_total: parkingPraiseRows.length,
      parking_praise_exceeding: exceedPraiseCount,
    },
    weekly_movers: newlyRisen,
    parking_praise_audit: parkingPraiseRows,
    questions: questionSummaries,
    vehicles: vehiclesSnapshot,
  };

  if (snapshot.stats.total_answers < 100) {
    throw new Error(`Validation failed: expected >=100 answers, got ${snapshot.stats.total_answers}`);
  }

  const tmpPath = `${SNAPSHOT_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(snapshot, null, 2), "utf8");
  fs.renameSync(tmpPath, SNAPSHOT_PATH);

  console.log(
    `Wrote ${SNAPSHOT_PATH}: week=${snapshot.week_start}, questions=${snapshot.stats.questions_count}, answers=${snapshot.stats.total_answers}, strict_parking_praise=${exceedPraiseCount}/${parkingPraiseRows.length}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
