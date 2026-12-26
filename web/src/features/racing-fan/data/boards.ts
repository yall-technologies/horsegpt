import "server-only";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Scope } from "../domain/spans";

export type BoardRow = { place: number; user_id: string; name: string; handle: string | null; is_me: boolean; races: number; points: number; winners: number; win_picks: number; exactas: number; was_place: number | null };
export type BoardAsk = { from: string; to: string; card?: string; track?: string; discipline?: string; scope?: Scope; group?: string; sort?: "points" | "winners" | "share"; least?: number };

/** Every leaderboard in the app comes from here: one race, any days, a track, a sport, friends or a league. */
export async function raceBoard(a: BoardAsk): Promise<Loaded<BoardRow>> {
  const { sb } = await db();
  return loadRows<BoardRow>(sb.rpc("race_board", {
    p_from: a.from, p_to: a.to, p_card: a.card ?? null, p_track: a.track || null, p_discipline: a.discipline || null, p_scope: a.scope ?? "all",
    p_group: a.group ?? null, p_sort: a.sort ?? "points", p_least: a.least ?? 1,
  }));
}
export type Vote = { card_id: string; race_date: string; votes: number; mine: boolean };
export const votesBetween = async (from: string, to: string) => loadRows<Vote>((await db()).sb.rpc("race_vote_counts", { p_from: from, p_to: to }));
