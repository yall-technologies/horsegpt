import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import type { ScoreRow } from "../domain/game";
import { loadAll } from "./load-all";

export type PlayerSettings = { shows: "members" | "friends" | "only_me"; hide_results: boolean; tell_scored: boolean; tell_scratched: boolean; tell_entered: boolean; tell_soon: boolean };
export const PLAYER_START: PlayerSettings = { shows: "members", hide_results: false, tell_scored: true, tell_scratched: true, tell_entered: true, tell_soon: true };

/** My settings, or the starting ones when I never saved any. When they can't be read, `state` says so and results count as hidden:
 *  nobody is shown what they may have asked not to see, and the form stays away so it can't save over the real choices. */
export type MySettings = PlayerSettings & { state: Loaded<never>["state"] };
export const mySettings = cache(async (): Promise<MySettings> => {
  const { sb, userId } = await db();
  if (!userId) return { ...PLAYER_START, state: "ok" };
  const r = await loadRows<PlayerSettings>(sb.from("race_players").select("shows,hide_results,tell_scored,tell_scratched,tell_entered,tell_soon").eq("user_id", userId).limit(1));
  if (r.state !== "ok") return { ...PLAYER_START, hide_results: true, state: r.state };
  return { ...(r.rows[0] ?? PLAYER_START), state: "ok" };
});
export async function myScores(): Promise<Loaded<ScoreRow>> {
  const { sb, userId } = await db();
  return loadAll<ScoreRow>((from, to) => sb.from("race_scores").select("card_id,race_date,points,win_pick,win_hit,place_hit,show_hit,exacta_hit,surprise,best,held,scored_at")
    .eq("user_id", userId ?? "").order("race_date", { ascending: false }).order("card_id").range(from, to));
}
/** Days I picked on, scored or not, for the days in a row. */
export async function myPickDays(): Promise<Loaded<{ card_id: string; day: string }>> {
  const { sb, userId } = await db();
  const r = await loadAll<{ card_id: string; race_cards: { race_date: string } | null }>((from, to) => sb.from("race_picks").select("card_id,race_cards(race_date)").eq("user_id", userId ?? "").order("card_id").range(from, to));
  return { state: r.state, rows: r.rows.flatMap((x) => (x.race_cards ? [{ card_id: x.card_id, day: x.race_cards.race_date }] : [])) };
}
