import "server-only";
import { db } from "@core/data/db";
import type { Goal } from "../domain/goals";
import type { SeasonKind } from "../domain/season";

/** My goals for one season. Null when they didn't load. */
export async function myGoals(season: number, by: SeasonKind): Promise<Goal[] | null> {
  const { sb, userId } = await db();
  if (!userId) return [];
  const { data, error } = await sb.from("result_goals").select("kind, target").eq("user_id", userId).eq("season", season).eq("counted_by", by).order("created_at");
  if (error) { console.error("season goals", error.message); return null; }
  return data as Goal[];
}
