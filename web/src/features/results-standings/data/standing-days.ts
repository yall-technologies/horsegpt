import "server-only";
import { after } from "next/server";
import { supabaseService } from "@core/supabase/service";
import { ranksOf, type Ranks, type StandRow } from "../domain/standing-depth";

const DAY_MS = 86_400_000;
const DAY_END = 10;
const ymd = (at: number) => new Date(at).toISOString().slice(0, DAY_END);

/** Keeps today's order of a board once a day, after the page is sent, and gives the order it had this many days back or the newest before that. */
export async function standingBefore(board: string, season: number, rows: StandRow[], days: number): Promise<{ day: string; ranks: Ranks } | null> {
  const svc = supabaseService();
  if (!svc || !rows.length) return null;
  const now = Date.now();
  after(async () => {
    const { error } = await svc.from("standing_days").upsert({ board, season, taken_on: ymd(now), ranks: ranksOf(rows) }, { onConflict: "board,season,taken_on", ignoreDuplicates: true });
    if (error) console.error("standing day", error.message);
  });
  const { data, error } = await svc.from("standing_days").select("taken_on, ranks").eq("board", board).eq("season", season)
    .lte("taken_on", ymd(now - days * DAY_MS)).order("taken_on", { ascending: false }).limit(1).maybeSingle();
  if (error) { console.error("standing before", error.message); return null; }
  const row = data as { taken_on: string; ranks: Ranks } | null;
  return row && { day: row.taken_on, ranks: row.ranks };
}
