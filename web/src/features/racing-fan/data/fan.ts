import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";

// Fan judging and fantasy (points only; no money, no prizes). Uses real events, classes, entries and results.
// Backend: supabase/migrations/20261217020000_horsegpt_wave5_groups.sql.

export type FanEvent = {
  id: string; name: string; slug: string; starts_on: string; ends_on: string | null; city: string | null; state: string | null;
  status: string; picks_open: boolean; my_picks: number; results_in: number;
};
export type FieldPair = { horse_name: string; rider_name: string | null; pick_key: string; classes: string | null; picked: boolean };
export type MyPick = { horse_name: string; rider_name: string | null; pick_key: string; points: number; runs: number };
export type BoardRow = { place: number; display_name: string; points: number; picks: number; is_me: boolean };
export type FanClass = { class_id: string; name: string; discipline: string | null; runs: number; scored_by_me: number; official_posted: number };
export type Run = {
  result_id: string; run_order: number | null; horse_name: string | null; rider_name: string | null; my_score: number | null;
  official_score: number | null; official: boolean; fan_avg: number | null; fans: number; place: number | null;
};
export type JudgeRow = { place: number; name: string; is_me: boolean; runs: number; points: number };

const EVENTS_SHOWN = 40, FANTASY_SHOWN = 100;

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<Loaded<T>> {
  const sb = await supabaseServer();
  return loadRows<T>(sb.rpc(fn, args));
}

export const fanEvents = () => rpc<FanEvent>("fan_events", { p_limit: EVENTS_SHOWN });
export const fantasyField = (event: string) => rpc<FieldPair>("fantasy_field", { p_event: event });
export const myPicks = (event: string) => rpc<MyPick>("fantasy_my_picks", { p_event: event });
export const leaderboard = (event: string) => rpc<BoardRow>("fantasy_leaderboard", { p_event: event, p_limit: FANTASY_SHOWN });
export const fanClasses = (event: string) => rpc<FanClass>("fan_classes", { p_event: event });
export const classBoard = (cls: string) => rpc<Run>("fan_class_board", { p_class: cls });
/** Whose scores came closest to the judges' at one show. */
export const judgeBoard = (event: string) => rpc<JudgeRow>("fan_judge_board", { p_event: event });
