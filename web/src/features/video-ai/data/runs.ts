import "server-only";
import { cache } from "react";
import { db, loaded, type Loaded } from "@core/data/db";
import type { ArenaRow, OfficialMatch, Pattern, RecapRow, RunCard, RunDetail } from "../domain/run-types";

// Reads of filmed runs. The database decides which runs a member may open; nothing here widens that.
export type RunScope = "mine" | "following" | "everyone" | "horse";
export type RunWant = Partial<Record<"animal" | "arena" | "pattern" | "size" | "tag" | "ground" | "from" | "to" | "words" | "sort", string>>;
const RUN_ID = /^[0-9a-f-]{36}$/i;

async function rows<T>(fn: string, args: Record<string, unknown> = {}): Promise<Loaded<T>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.rpc(fn, args);
  return loaded(data as T[] | null, error, fn);
}

async function cardsFor(ids: Loaded<string>): Promise<Loaded<RunCard>> {
  if (ids.failed || !ids.rows.length) return { rows: [], failed: ids.failed };
  return rows<RunCard>("video_run_cards", { p_runs: ids.rows });
}

export async function listRuns(scope: RunScope, want: RunWant = {}, limit: number | null = null, skip = 0): Promise<Loaded<RunCard>> {
  return cardsFor(await rows<string>("video_run_list", { p_scope: scope, p_want: want, p_limit: limit, p_skip: skip }));
}
export const boardRuns = async (arena: string, pattern: string, size: string | null) => cardsFor(await rows<string>("video_board", { p_arena: arena, p_pattern: pattern, p_size: size }));
export const runsFromThisDay = async () => cardsFor(await rows<string>("video_on_this_day"));
export const listArenas = (words: string | null, limit: number) => rows<ArenaRow>("video_arenas", { p_words: words, p_limit: limit });
export const recap = (from: string, to: string) => rows<RecapRow>("video_recap", { p_from: from, p_to: to });
export const officialMatches = (runId: string) => rows<OfficialMatch>("video_official_matches", { p_run: runId });

export const getRun = cache(async (logId: string): Promise<RunDetail | null> => {
  if (!RUN_ID.test(logId)) return null;
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data } = await sb.rpc("video_run_get", { p_log: logId });
  return (data as RunDetail | null) ?? null;
});

export async function streakWeeks(): Promise<number> {
  const { sb, userId } = await db();
  if (!userId) return 0;
  const { data } = await sb.rpc("video_streak");
  return typeof data === "number" ? data : 0;
}

/** False only for a rider under 13 with no parent linked: no sharing and no AI until a parent is. */
export async function mayShare(): Promise<boolean> {
  const { sb, userId } = await db();
  if (!userId) return false;
  const { data } = await sb.rpc("video_me_ok");
  return data === true;
}

export async function modelOk(key: string): Promise<boolean> {
  const { sb, userId } = await db();
  if (!userId) return false;
  const { data } = await sb.rpc("video_model_ok", { p_key: key });
  return data === true;
}

export const listPatterns = cache(async (): Promise<Pattern[]> => {
  const { sb, userId } = await db();
  if (!userId) return [];
  const { data, error } = await sb.from("video_patterns").select("key,name,turn_word,sizes").eq("active", true).order("sort");
  return loaded(data as Pattern[] | null, error, "listPatterns").rows;
});
