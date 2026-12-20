import "server-only";
import { addDays } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import { listHorses } from "@/lib/data/care";
import { listProgress, missedRounds, runsOn, weeklyCompletion, type Missed, type RoundItem, type RoundList, type RoundTick } from "@/lib/rounds";
import type { Progress } from "@/lib/barn-shared";

const LIST_LIMIT = 100;
const TICK_LIMIT = 8000;
const LOOKBACK_DAYS = 14;
const WEEK_DAYS = 7;
const ALL_DAYS = Array.from({ length: WEEK_DAYS }, (_, day) => day);

export type RoundOverview = {
  state: "ok" | "missing" | "error"; lists: RoundList[]; ticks: RoundTick[]; horseIds: string[];
  today: Progress[]; missed: Missed[]; weekly: ReturnType<typeof weeklyCompletion>; nowHm: string; barnId: string | null;
};

async function roundLists(): Promise<Loaded<RoundList>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<{ id: string; name: string; time_of_day: string | null; days: number[] | null; items: RoundItem[] | null; active: boolean; barn_id: string | null }>(
    sb.from("checklists").select("id,name,time_of_day,days,items,active,barn_id").order("created_at").limit(LIST_LIMIT));
  return { state: r.state, rows: r.rows.map((x) => ({ id: x.id, name: x.name, timeOfDay: x.time_of_day, days: x.days ?? ALL_DAYS, items: Array.isArray(x.items) ? x.items : [], active: x.active, barnId: x.barn_id })) };
}

async function roundTicks(from: string, to: string): Promise<Loaded<RoundTick>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<{ checklist_id: string; item_key: string; on_date: string; note: string | null; something_different: boolean; done_by: string | null; done_at: string | null }>(
    sb.from("checklist_ticks").select("checklist_id,item_key,on_date,note,something_different,done_by,done_at").gte("on_date", from).lte("on_date", to).order("done_at", { ascending: false }).limit(TICK_LIMIT));
  return { state: r.state, rows: r.rows.map((t) => ({ checklistId: t.checklist_id, itemKey: t.item_key, onDate: t.on_date, note: t.note, different: t.something_different, doneBy: t.done_by, doneAt: t.done_at })) };
}

export async function roundOverview(today: string): Promise<RoundOverview> {
  const tz = await getTz();
  const [lists, ticks, horses] = await Promise.all([roundLists(), roundTicks(addDays(today, -LOOKBACK_DAYS), today), listHorses()]);
  const horseIds = horses.rows.map((h) => h.id);
  const nowHm = new Date().toLocaleTimeString("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit" });
  const todays = lists.rows.filter((l) => runsOn(l, today)).map((l) => { const p = listProgress(l, ticks.rows, today, horseIds); return { id: l.id, name: l.name, timeOfDay: l.timeOfDay, done: p.done, total: p.total, different: p.different }; });
  return { state: lists.state === "ok" && ticks.state === "error" ? "error" : lists.state, lists: lists.rows, ticks: ticks.rows, horseIds, today: todays,
    missed: missedRounds(lists.rows, ticks.rows, today, nowHm, horseIds), weekly: weeklyCompletion(lists.rows, ticks.rows, today, horseIds), nowHm, barnId: lists.rows.find((l) => l.barnId)?.barnId ?? null };
}
