import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";
import type { Measure } from "../domain/challenges";
import { num } from "./rides";

export type Challenge = {
  id: string; title: string; about: string | null; measure: Measure; target: number | null;
  starts_on: string; ends_on: string; visibility: string; mine: boolean; joined: boolean;
};
export type BoardRow = { place: number; rider_name: string | null; have: number; rides: number; check_it: boolean; me: boolean };
const COLS = "id,user_id,title,about,measure,target,starts_on,ends_on,visibility";
const MOST = 200;
type Row = Omit<Challenge, "mine" | "joined" | "target"> & { user_id: string; target: unknown };

/** Challenges I can see, with whether I made or joined each. One id: just that one. */
export async function listChallenges(id?: string): Promise<Loaded<Challenge>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const all = sb.from("ride_challenges").select(COLS).order("ends_on", { ascending: false }).limit(MOST);
  const people = sb.from("ride_challenge_people").select("challenge_id").eq("user_id", userId);
  const [c, p] = await Promise.all([id ? all.eq("id", id) : all, id ? people.eq("challenge_id", id) : people]);
  const rows = loaded((c.data ?? []) as Row[], c.error, "ride challenges");
  const mine = loaded((p.data ?? []) as { challenge_id: string }[], p.error, "ride challenge people");
  const joined = new Set(mine.rows.map((r) => r.challenge_id));
  return {
    failed: rows.failed || mine.failed,
    rows: rows.rows.map(({ user_id, target, ...r }) => ({ ...r, target: num(target), mine: user_id === userId, joined: joined.has(r.id) })),
  };
}

export async function challengeBoard(id: string): Promise<Loaded<BoardRow>> {
  const { sb } = await db();
  const { data, error } = await sb.rpc("ride_challenge_board", { p_challenge: id });
  const out = loaded((data ?? []) as BoardRow[], error, "ride_challenge_board");
  return { failed: out.failed, rows: out.rows.map((r) => ({ ...r, have: Number(r.have ?? 0) })) };
}
