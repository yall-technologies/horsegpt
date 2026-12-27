import "server-only";
import { hoursOf } from "@/lib/barn-hours";
import { addDays, ymdIn, zonedToUtc } from "@/lib/care-dates";
import { listCareRecords } from "@/lib/data/care";
import { roundOverview } from "@/lib/data/barn-deep";
import { db } from "@core/data/db";
import { loadRows } from "@core/data/safe";
import { listProgress, plainNote, problemTitle, runsOn, splitKey } from "@/lib/rounds";
import type { DayReads } from "../domain/day-summary";
import { labelOf } from "../domain/lists";
import { barnChores } from "./chores";
import { careSheets, type Sheet } from "./horse-cards";
import { optionsFor } from "./options";
import { peopleNames } from "./people";
import { allRepairs } from "./repairs";
import { barnRows } from "./rows";
import { stockMore, stockMoves } from "./stock";

type Entry = { user_id: string; clock_in: string; clock_out: string | null; away_why: string | null };
const NOTES_MAX = 200;
const somebody = "Somebody who left";
/** What the barn walk's "Something's wrong" writes. Checklist problems are read from their ticks instead, so none counts twice. */
const WALKED = problemTitle("Barn walk", "Looked over");

/** Which of these were set up after that day, so a day never says something was missed before it existed. */
async function madeAfter(table: "feed_plans" | "checklists" | "barn_horse_jobs", ids: string[], day: string, tz: string): Promise<ReadonlySet<string>> {
  if (!ids.length) return new Set();
  const { sb } = await db();
  const later = await loadRows<{ id: string }>(sb.from(table).select("id").in("id", ids).gte("created_at", zonedToUtc(addDays(day, 1), "00:00", tz)));
  return new Set(later.rows.map((r) => r.id));
}

async function lists(barn: string, day: string, tz: string) {
  const rounds = await roundOverview(day);
  const mine = rounds.lists.filter((l) => l.barnId === barn);
  const later = await madeAfter("checklists", mine.map((l) => l.id), day, tz);
  const progress = mine.filter((l) => runsOn(l, day) && l.items.length).flatMap((l) => {
    const { states } = listProgress(l, rounds.ticks, day, rounds.horseIds);
    if (later.has(l.id) && !l.items.some((_, i) => states[i]?.done)) return [];
    return [{ name: l.name, total: l.items.length, left: l.items.filter((_, i) => !states[i]?.done).map((item) => item.label) }];
  });
  const problems = rounds.ticks.filter((t) => t.onDate === day && t.different).flatMap((t) => {
    const list = mine.find((l) => l.id === t.checklistId);
    const item = list?.items.find((i) => i.key === splitKey(t.itemKey).item);
    return list ? [{ about: `${list.name}, ${item?.label ?? "an item"}`, note: plainNote(t.note), href: "/barn/checklists" }] : [];
  });
  return { progress, problems };
}

async function walked(sheets: readonly Sheet[], day: string) {
  const records = await listCareRecords({ areas: ["barn"], kinds: ["daily_care_note"], limit: NOTES_MAX });
  return records.rows.filter((r) => r.date === day && r.title === WALKED).flatMap((r) => {
    const horse = sheets.find((s) => s.id === r.animalId);
    return horse ? [{ about: horse.name, note: String((r.details as { findings?: unknown }).findings ?? ""), href: "/barn/horses" }] : [];
  });
}

async function clockRows(barn: string, day: string, tz: string, names: Map<string, string>) {
  const rows = await barnRows<Entry>("time_entries", "user_id,clock_in,clock_out,away_why", barn, { from: { clock_in: zonedToUtc(day, "00:00", tz) }, to: { clock_in: zonedToUtc(addDays(day, 1), "00:00", tz) }, order: "clock_in" });
  return rows.rows.filter((e) => ymdIn(e.clock_in, tz) === day).map((e) => ({
    name: names.get(e.user_id) ?? somebody, open: !e.clock_out, away: Boolean(e.away_why),
    hours: e.clock_out ? hoursOf({ userId: e.user_id, clockIn: e.clock_in, clockOut: e.clock_out }) : 0,
  }));
}

/** Everything the summary of one past day is made from. */
export async function dayReads(barn: string, day: string, tz: string, manage: boolean): Promise<DayReads> {
  const [names, sheets, rounds, chores, repairs, moves, items, options] = await Promise.all([
    peopleNames(barn, null), careSheets(barn, day), lists(barn, day, tz), barnChores(barn, tz), allRepairs(barn),
    stockMoves(barn, zonedToUtc(day, "00:00", tz)), stockMore(barn), optionsFor(barn, ["duties"]),
  ]);
  const [seen, team, laterFeeds, laterJobs] = await Promise.all([
    walked(sheets, day), manage ? clockRows(barn, day, tz, names) : null,
    madeAfter("feed_plans", sheets.flatMap((s) => s.feeds.map((f) => f.planId)), day, tz),
    madeAfter("barn_horse_jobs", sheets.flatMap((s) => s.jobs.map((j) => j.id)), day, tz),
  ]);
  const on = (iso: string | null) => Boolean(iso) && ymdIn(iso!, tz) === day;
  return {
    feeds: sheets.flatMap((s) => s.feeds.filter((f) => f.ticked || !laterFeeds.has(f.planId)).map((f) => ({ name: s.name, time: f.time, ticked: f.ticked }))),
    lists: rounds.progress,
    chores: chores.rows.filter((c) => c.day === day).map((c) => ({ title: c.title, done: c.state === "done", who: c.reports.filter((r) => r.state === "done").map((r) => names.get(r.user_id) ?? somebody) })),
    jobs: sheets.flatMap((s) => s.jobs.filter((j) => j.done || !laterJobs.has(j.id)).map((j) => ({ horse: s.name, job: labelOf(options.duties, j.duty_key), done: j.done }))),
    problems: [...rounds.problems, ...seen],
    clock: team,
    repairs: { reported: repairs.rows.filter((r) => on(r.created_at)).map((r) => r.title), fixed: repairs.rows.filter((r) => r.state === "done" && on(r.done_at)).map((r) => r.title) },
    moves: moves.filter((m) => on(m.created_at)).map((m) => { const item = items.find((i) => i.id === m.item_id); return { item: item?.name ?? "An item that was removed", unit: item?.unit ?? null, change: Number(m.change), why: m.why }; }),
  };
}
