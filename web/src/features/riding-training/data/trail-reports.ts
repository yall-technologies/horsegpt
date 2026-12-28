import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { ymdAdd } from "../domain/ride-core";
import type { Report } from "../domain/trail-warn";

const MOST = 200;

export type TrailReport = Report & { place: string; note: string | null; seen_on: string; mine: boolean };

/** Reports from the last `days` days, newest first. */
export async function listReports(days: number): Promise<Loaded<TrailReport>> {
  const [{ sb, userId }, tz] = await Promise.all([db(), getTz()]);
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("trail_reports").select("id,user_id,route_id,place,lat,lng,words,note,seen_on")
    .gte("seen_on", ymdAdd(todayIn(tz), -days)).order("seen_on", { ascending: false }).order("created_at", { ascending: false }).limit(MOST);
  const out = loaded((data ?? []) as (TrailReport & { user_id: string })[], error, "listReports");
  return { rows: out.rows.map(({ user_id, ...r }) => ({ ...r, mine: user_id === userId })), failed: out.failed };
}
