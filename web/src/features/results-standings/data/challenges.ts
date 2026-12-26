import "server-only";
import { cache } from "react";
import { db } from "@core/data/db";
import { resultsFor, type Kind, type Src } from "@/lib/data/results-read";
import { CHALLENGE_LINES } from "../config/limits";
import { scoreOf, type Points, type Score } from "../domain/challenge";

export type Challenge = Points & { id: string; owner_id: string; name: string; starts_on: string; ends_on: string; code: string; created_at: string };
export type Entry = { id: string; user_id: string; kind: Kind; src: Src; ref: string; name: string; joined_at: string };
export type Peek = Points & { id: string; name: string; starts_on: string; ends_on: string; people: number; joined: boolean; held_kind: string | null; held_src: string | null; held_ref: string | null; held_name: string | null };
const COLS = "id, owner_id, name, starts_on, ends_on, points_run, points_check, points_win, code, created_at";

/** The challenges I started or joined, the ones ending last first. Null when they didn't load. */
export const myChallenges = cache(async (): Promise<Challenge[] | null> => {
  const { sb, userId } = await db();
  if (!userId) return [];
  const { data, error } = await sb.from("result_challenges").select(COLS).order("ends_on", { ascending: false });
  if (error) { console.error("challenges", error.message); return null; }
  return data as Challenge[];
});

/** What the link shows before joining. Undefined when no challenge has this code, null when it didn't load. */
export async function peekChallenge(code: string): Promise<Peek | null | undefined> {
  const { sb } = await db();
  const { data, error } = await sb.rpc("result_challenge_peek", { p_code: code });
  if (error) { console.error("challenge peek", error.message); return null; }
  return (data as Peek[])[0];
}

export type Standing = Entry & { score: Score | null };
export async function challengeBoard(c: Challenge): Promise<Standing[] | null> {
  const { sb } = await db();
  const { data, error } = await sb.from("result_challenge_entries").select("id, user_id, kind, src, ref, name, joined_at").eq("challenge_id", c.id);
  if (error) { console.error("challenge entries", error.message); return null; }
  const rows = await Promise.all((data as Entry[]).map(async (e): Promise<Standing> => {
    const got = await resultsFor(e.kind, e.src, e.ref, CHALLENGE_LINES);
    return { ...e, score: got.ok ? scoreOf(got.data, c.starts_on, c.ends_on, c) : null };
  }));
  return rows.sort((a, b) => (b.score?.points ?? -1) - (a.score?.points ?? -1) || a.name.localeCompare(b.name));
}
