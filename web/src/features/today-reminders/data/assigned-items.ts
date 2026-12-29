import "server-only";
import { addDays, todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { db } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import { callName, listHorses } from "@/lib/data/care";
import { calendarRangeCached, daysOf } from "./calendar-range";

const LOOKBACK_DAYS = 14;
const DEFAULT_AHEAD = 60;

export type Assigned = {
  eventId: string; occursAt: string; day: string; /** The planned date, before any move: what Done needs. */ plannedAt: string; title: string; animalName: string | null; status: string;
};

type RangeRow = { event_id: string; occurs_at: string; original_at: string; title: string; status: string; all_day: boolean; assignees: string[] | null; animal_id: string | null };

export async function assignedItems(opts: { onlyMine: boolean; days?: number }): Promise<Loaded<Assigned>> {
  const { userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const tz = await getTz();
  const today = todayIn(tz);
  const from = `${addDays(today, -LOOKBACK_DAYS)}T00:00:00Z`;
  const to = `${addDays(today, opts.days ?? DEFAULT_AHEAD)}T00:00:00Z`;
  const [r, horses] = await Promise.all([loadRows<RangeRow>(calendarRangeCached({ p_from: from, p_to: to, p_barn: null, p_animals: null, p_areas: null })), listHorses()]);
  const names = new Map(horses.rows.map((h) => [h.id, callName(h)]));
  const kept = r.rows.filter((x) => (opts.onlyMine ? (x.assignees ?? []).includes(userId) : (x.assignees ?? []).length > 0) && x.status !== "done" && x.status !== "skipped");
  const rows = (await daysOf(kept, tz))
    .map((x) => ({ eventId: x.event_id, occursAt: x.occurs_at, day: x.day, plannedAt: x.original_at, title: x.title, animalName: (x.animal_id && names.get(x.animal_id)) || null, status: x.status === "done" || x.status === "skipped" ? x.status : "open" }));
  rows.sort((a, b) => a.occursAt.localeCompare(b.occursAt));
  return { rows, state: r.state };
}
