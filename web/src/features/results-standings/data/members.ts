import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import type { FollowTarget } from "../domain/follow";
import type { Tell } from "../domain/news";
import { NO_VOTES, type Votes } from "../domain/trust";

// What members add around published results (20261225120100_horsegpt_results_members.sql). A read that fails is logged and gives null, so a
// screen can say it didn't load and never shows an empty list as the truth.
export type Mark = { run_key: string; label: string; event_date: string | null; animal_id: string | null; entry_fee_cents: number | null; note: string | null };
export type Follow = FollowTarget & { id: string; name: string; alerts: boolean; seen_keys: string[]; tell: Tell; quiet: boolean; pinned: boolean };
type Failure = { message: string } | null;

function rowsOr<T>(what: string, r: { data: unknown; error: Failure }): T[] | null {
  if (r.error) { console.error(what, r.error.message); return null; }
  return (r.data ?? []) as T[];
}

export const myMarks = cache(async (): Promise<Mark[] | null> => {
  const { sb, userId } = await db();
  if (!userId) return [];
  return rowsOr<Mark>("result marks", await sb.from("result_marks").select("run_key, label, event_date, animal_id, entry_fee_cents, note").eq("user_id", userId));
});

export const myFollows = cache(async (): Promise<Follow[] | null> => {
  const { sb, userId } = await db();
  if (!userId) return [];
  return rowsOr<Follow>("result follows", await sb.from("result_follows").select("id, kind, src, ref, name, alerts, seen_keys, tell, quiet, pinned").eq("user_id", userId).order("name"));
});

export async function votesOn(keys: string[]): Promise<Map<string, Votes> | null> {
  const { sb } = await db();
  const rows = rowsOr<{ run_key: string; said_right: number; said_wrong: number; mine: Votes["mine"] }>("result votes", await sb.rpc("result_vote_counts", { p_run_keys: keys }));
  return rows && new Map(rows.map((r) => [r.run_key, { right: Number(r.said_right), wrong: Number(r.said_wrong), mine: r.mine }]));
}
export const votesFor = (all: Map<string, Votes> | null, key: string): Votes => all?.get(key) ?? NO_VOTES;

export type Favorite = { run_key: string; votes: number; mine: boolean };
export async function favoritesAt(eventKey: string): Promise<Favorite[] | null> {
  const { sb } = await db();
  const rows = rowsOr<Favorite>("result favorites", await sb.rpc("result_favorite_counts", { p_event_key: eventKey }));
  return rows && rows.map((r) => ({ ...r, votes: Number(r.votes) }));
}
