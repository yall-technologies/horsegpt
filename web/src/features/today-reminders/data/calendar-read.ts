import "server-only";
import type { AreaSlug } from "@/lib/areas";
import { addDays, todayIn, ymdIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { db, type Loaded } from "@core/data/db";
import { eventDetails, horsesOf, range } from "./calendar-range";
import {
  EVENT_COLS, HI_PAD_DAYS, LOOKAHEAD_DAYS, LOOKBACK_DAYS, TIME_SLICE, UUID_RX, areaOf, matchesFilter, planOf, sourceKind, statusOf, toRule,
  type CalendarFilter, type CalendarItem, type EventRow, type Occurrence,
} from "./calendar-types";
import { planWords } from "../domain/repeat-plan";
import { lastDay } from "../domain/when";

export async function listCalendar(from: string, to: string, tz: string, f: CalendarFilter = {}, opts: { includeOverdue?: boolean; limit?: number } = {}): Promise<Loaded<Occurrence>> {
  const { userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const today = todayIn(tz);
  const lo = `${addDays(from < today ? from : today, -LOOKBACK_DAYS)}T00:00:00Z`;
  const hi = `${addDays(to, HI_PAD_DAYS)}T00:00:00Z`;
  const res = await range(lo, hi, f.areas);
  const openAll = res.rows.filter((r) => statusOf(r.status) === "open");
  const horses = await horsesOf([...new Set(openAll.map((r) => r.event_id))], new Map(openAll.map((r) => [r.event_id, r.animal_id])));
  const open = openAll.filter((r) => matchesFilter({ area: areaOf(r.area_code), animalIds: horses.get(r.event_id) ?? [] }, f));
  open.sort((x, y) => x.original_at.localeCompare(y.original_at));
  const details = await eventDetails([...new Set(open.map((r) => r.event_id))]);
  const seen = new Set<string>();
  const out: Occurrence[] = [];
  for (const r of open) {
    const first = !seen.has(r.event_id);
    seen.add(r.event_id);
    const on = ymdIn(r.occurs_at, tz);
    if (on > to || (on < from && !opts.includeOverdue && lastDay(r.occurs_at, r.ends_at ?? null, tz) < from)) continue;
    const e = details.get(r.event_id);
    out.push({
      id: r.event_id, animalId: r.animal_id, animalIds: horses.get(r.event_id) ?? [], area: areaOf(r.area_code), kind: r.kind, title: r.title, notes: r.notes,
      startsAt: r.occurs_at, allDay: r.all_day, repeatRule: e ? toRule(e) : null, seriesEnd: e?.repeat_until ?? null,
      sourceKind: sourceKind(e?.source_table ?? null), sourceId: e?.source_id ?? null, status: "open", occursAt: r.original_at,
      on, next: first, endsOn: lastDay(r.occurs_at, r.ends_at ?? null, tz), planWords: e ? planWords(planOf(e), today) : null, mine: (r.assignees ?? []).includes(userId),
    });
  }
  out.sort((x, y) => x.on.localeCompare(y.on) || (x.allDay === y.allDay ? x.startsAt.slice(TIME_SLICE).localeCompare(y.startsAt.slice(TIME_SLICE)) : x.allDay ? -1 : 1));
  return { rows: opts.limit ? out.slice(0, opts.limit) : out, failed: res.failed };
}

export async function getCalendarItem(id: string): Promise<CalendarItem | null> {
  if (!UUID_RX.test(id)) return null;
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data, error } = await sb.from("calendar_events").select(EVENT_COLS).eq("id", id).maybeSingle();
  if (error || !data) return null;
  const e = data as EventRow;
  const tz = await getTz();
  const today = todayIn(tz);
  const from = `${addDays(today, -LOOKBACK_DAYS)}T00:00:00Z` > e.starts_at ? `${addDays(today, -LOOKBACK_DAYS)}T00:00:00Z` : e.starts_at;
  const res = await range(from, `${addDays(today, LOOKAHEAD_DAYS)}T00:00:00Z`, [areaOf(e.area_code)]);
  const occ = res.rows.filter((r) => r.event_id === id && statusOf(r.status) === "open").sort((x, y) => x.original_at.localeCompare(y.original_at))[0];
  if (!occ) return null;
  const horses = await horsesOf([id], new Map([[id, e.animal_id]]));
  return {
    id, animalId: e.animal_id, animalIds: horses.get(id) ?? [], area: areaOf(e.area_code), kind: e.kind, title: e.title, notes: e.notes, startsAt: occ.occurs_at, allDay: e.all_day,
    repeatRule: toRule(e), seriesEnd: e.repeat_until, sourceKind: sourceKind(e.source_table), sourceId: e.source_id, status: "open", occursAt: occ.original_at,
  };
}

export async function areaSummaries(from: string, to: string, tz: string): Promise<{ byArea: Map<AreaSlug, { count: number; next: Occurrence | null }>; failed: boolean }> {
  const { rows, failed } = await listCalendar(from, to, tz);
  const byArea = new Map<AreaSlug, { count: number; next: Occurrence | null }>();
  for (const o of rows) {
    const cur = byArea.get(o.area) ?? { count: 0, next: null };
    cur.count++;
    if (!cur.next) cur.next = o;
    byArea.set(o.area, cur);
  }
  return { byArea, failed };
}
