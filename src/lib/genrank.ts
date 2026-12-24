import "server-only";

const BASE_URL = "https://www.genrank.com/api/v2";

export interface GenRankRun {
  id: string;
  week_start: string;
  scope: string;
  language: string;
  status: string;
  questions_total: number;
  questions_completed: number;
}

export interface FreshnessStatus {
  snapshotWeek: string;
  liveWeek: string | null;
  isUpToDate: boolean;
  checkedAt: string;
  source: "live-runs" | "cache" | "fallback";
  error?: string;
}

const g = globalThis as unknown as {
  __naerilsuRunCache?: { run: GenRankRun; fetchedAt: number };
};

const CACHE_TTL_MS = 15 * 60 * 1000;

function resolveApiKey(): string | null {
  const raw = process.env.GENRANK_API_KEY?.replace(/^\uFEFF/, "").trim();
  if (!raw) return null;
  const tokenMatch = raw.match(/grk_[A-Za-z0-9_-]+/);
  if (tokenMatch) return tokenMatch[0];
  return raw
    .replace(/^GENRANK_API_KEY\s*=\s*/i, "")
    .replace(/^Bearer\s+/i, "")
    .replace(/^['"]+|['"]+$/g, "")
    .trim();
}

async function fetchRunsWithBackoff(attempt = 0): Promise<GenRankRun[]> {
  const apiKey = resolveApiKey();
  if (!apiKey) {
    throw new Error("GENRANK_API_KEY missing");
  }
  const res = await fetch(`${BASE_URL}/runs?language=ko`, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
      "User-Agent": "Naerilsu-SSR/1.0 (+https://www.genrank.com)",
    },
    signal: AbortSignal.timeout(10000),
    next: { revalidate: 900 },
  });
  if ((res.status === 429 || res.status >= 500) && attempt < 2) {
    const retryAfter = Number(res.headers.get("Retry-After") || "0");
    const delayMs = retryAfter > 0 && retryAfter <= 8 ? retryAfter * 1000 : 1200 * (attempt + 1);
    await new Promise((r) => setTimeout(r, delayMs));
    return fetchRunsWithBackoff(attempt + 1);
  }
  if (!res.ok) {
    throw new Error(`GenRank /runs HTTP ${res.status}`);
  }
  const json = (await res.json()) as { runs?: GenRankRun[] };
  return (json.runs ?? []).filter((r) => r.status === "completed");
}

export async function checkGenRankFreshness(snapshotWeek: string): Promise<FreshnessStatus> {
  const now = Date.now();
  const cached = g.__naerilsuRunCache;
  if (cached && now - cached.fetchedAt < CACHE_TTL_MS) {
    return {
      snapshotWeek,
      liveWeek: cached.run.week_start,
      isUpToDate: cached.run.week_start === snapshotWeek,
      checkedAt: new Date(cached.fetchedAt).toISOString(),
      source: "cache",
    };
  }
  try {
    const runs = await fetchRunsWithBackoff();
    const latest = runs[0];
    if (latest) {
      g.__naerilsuRunCache = { run: latest, fetchedAt: now };
      return {
        snapshotWeek,
        liveWeek: latest.week_start,
        isUpToDate: latest.week_start === snapshotWeek,
        checkedAt: new Date(now).toISOString(),
        source: "live-runs",
      };
    }
    return {
      snapshotWeek,
      liveWeek: null,
      isUpToDate: true,
      checkedAt: new Date(now).toISOString(),
      source: "fallback",
      error: "No completed runs returned",
    };
  } catch (err) {
    return {
      snapshotWeek,
      liveWeek: cached?.run.week_start ?? null,
      isUpToDate: true,
      checkedAt: new Date(now).toISOString(),
      source: "fallback",
      error: err instanceof Error ? err.message : "Unknown error",
    };
  }
}
