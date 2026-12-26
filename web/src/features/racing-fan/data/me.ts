import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import { HISTORY_DAYS, SCORES_READ } from "../config/limits";
import type { Finish } from "../domain/hits";
import type { ScoreRow } from "../domain/game";

export type PlayerSettings = { shows: "members" | "friends" | "only_me"; hide_results: boolean; tell_scored: boolean; tell_scratched: boolean; tell_entered: boolean; tell_soon: boolean };
export const PLAYER_START: PlayerSettings = { shows: "members", hide_results: false, tell_scored: true, tell_scratched: true, tell_entered: true, tell_soon: true };

export const mySettings = cache(async (): Promise<PlayerSettings> => {
  const { sb, userId } = await db();
  if (!userId) return PLAYER_START;
  const r = await loadRows<PlayerSettings>(sb.from("race_players").select("shows,hide_results,tell_scored,tell_scratched,tell_entered,tell_soon").eq("user_id", userId).limit(1));
  return r.rows[0] ?? PLAYER_START;
});
export async function myScores(): Promise<Loaded<ScoreRow>> {
  const { sb, userId } = await db();
  return loadRows<ScoreRow>(sb.from("race_scores").select("card_id,race_date,points,win_pick,win_hit,place_hit,show_hit,exacta_hit,surprise,best,held,scored_at")
    .eq("user_id", userId ?? "").order("race_date", { ascending: false }).limit(SCORES_READ));
}
/** Days I picked on, scored or not, for the days in a row. */
export async function myPickDays(): Promise<{ card_id: string; day: string }[]> {
  const { sb, userId } = await db();
  const r = await loadRows<{ card_id: string; race_cards: { race_date: string } | null }>(sb.from("race_picks").select("card_id,race_cards(race_date)").eq("user_id", userId ?? "").limit(SCORES_READ));
  return r.rows.flatMap((x) => (x.race_cards ? [{ card_id: x.card_id, day: x.race_cards.race_date }] : []));
}
export type PastPick = { card_id: string; win_entry: string | null; place_entry: string | null; show_entry: string | null; exacta_first: string | null; exacta_second: string | null; finish: Finish | null };
/** What I picked in races with results, with the finish. */
export async function myPastPicks(): Promise<Loaded<PastPick>> {
  const { sb } = await db();
  return loadRows<PastPick>(sb.rpc("race_leaderboard_rows", { p_days: HISTORY_DAYS }).eq("is_me", true));
}
