import { NextResponse } from "next/server";
import { SNAPSHOT } from "@/lib/data";
import { checkGenRankFreshness } from "@/lib/genrank";

export async function GET() {
  const status = await checkGenRankFreshness(SNAPSHOT.week_start);
  return NextResponse.json(status, {
    headers: {
      "Cache-Control": "public, s-maxage=900, stale-while-revalidate=3600",
    },
  });
}
