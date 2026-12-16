import "server-only";
import { isAreaSlug, type AreaSlug } from "@/lib/areas";
import { addDays, occurrences, parseRepeat, stepDate, ymdIn } from "@/lib/care-dates";
import { db, loaded, savedError, type Loaded, type Saved } from "./db";

// The one calendar. Expected tables (horsegpt schema):
//   calendar_items: id, barn_id, animal_id, area, kind, title, notes, starts_at, ends_at, all_day, repeat_rule,
//                   series_end (date), source_kind, source_id, status ('open'|'done'|'skipped'), assigned_to,
//                   visibility, created_by, created_at
//     A repeating item keeps one row: starts_at is the next open date; marking it done moves starts_at on.
//   reminders: id, calendar_item_id, user_id, before_minutes, channel ('app'|'email'), sent_at

export type CalendarItem = {
  id: string; animalId: string | null; area: AreaSlug; kind: string; title: string; notes: string | null;
  startsAt: string; allDay: boolean; repeatRule: string | null; seriesEnd: string | null;
  sourceKind: string | null; sourceId: string | null; status: "open" | "done" | "skipped";
};

/** One date of an item on the calendar (a repeating item has many). */
export type Occurrence = CalendarItem & { on: string; next: boolean };

type Row = {
  id: string; animal_id: string | null; area: string; kind: string | null; title: string; notes: string | null; starts_at: string;
  all_day: boolean | null; repeat_rule: string | null; series_end: string | null; source_kind: string | null; source_id: string | null; status: string | null;
};
const COLS = "id,animal_id,area,kind,title,notes,starts_at,all_day,repeat_rule,series_end,source_kind,source_id,status";
const toItem = (r: Row): CalendarItem => ({
  id: r.id, animalId: r.animal_id, area: isAreaSlug(r.area) ? r.area : "calendar", kind: r.kind ?? "event", title: r.title, notes: r.notes,
  startsAt: r.starts_at, allDay: r.all_day ?? false, repeatRule: r.repeat_rule, seriesEnd: r.series_end,
  sourceKind: r.source_kind, sourceId: r.source_id, status: r.status === "done" || r.status === "skipped" ? r.status : "open",
});

export type CalendarFilter = { horseIds?: string[]; areas?: AreaSlug[] };

function matches(i: CalendarItem, f: CalendarFilter) {
  if (f.areas?.length && !f.areas.includes(i.area)) return false;
  // Barn-wide items (no horse) show under every horse filter.
  if (f.horseIds?.length && i.animalId && !f.horseIds.includes(i.animalId)) return false;
  return true;
}

/**
 * Open items with a date in [from, to] (YYYY-MM-DD in tz), repeating ones expanded, sorted by time.
 * Items before `from` that are still open come back too when includeOverdue is set.
 */
export async function listCalendar(from: string, to: string, tz: string, f: CalendarFilter = {}, opts: { includeOverdue?: boolean; limit?: number } = {}): Promise<Loaded<Occurrence>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  // A day's edges in any zone are within 14 hours of UTC midnight.
  const lo = `${addDays(from, -1)}T00:00:00Z`;
  const hi = `${addDays(to, 2)}T00:00:00Z`;
  const one = sb.from("calendar_items").select(COLS).eq("status", "open").is("repeat_rule", null).lte("starts_at", hi);
  const [single, repeating] = await Promise.all([
    (opts.includeOverdue ? one : one.gte("starts_at", lo)).order("starts_at").limit(opts.limit ?? 2000),
    sb.from("calendar_items").select(COLS).eq("status", "open").not("repeat_rule", "is", null).lte("starts_at", hi).limit(1000),
  ]);
  const a = loaded((single.data ?? []) as Row[], single.error, "listCalendar");
  const b = loaded((repeating.data ?? []) as Row[], repeating.error, "listCalendar repeating");
  const out: Occurrence[] = [];
  for (const it of a.rows.map(toItem)) {
    if (!matches(it, f)) continue;
    const on = ymdIn(it.startsAt, tz);
    if (on <= to && (opts.includeOverdue || on >= from)) out.push({ ...it, on, next: true });
  }
  for (const it of b.rows.map(toItem)) {
    if (!matches(it, f)) continue;
    const first = ymdIn(it.startsAt, tz);
    if (opts.includeOverdue && first < from) out.push({ ...it, on: first, next: true });
    for (const on of occurrences(first, it.repeatRule, from, to, it.seriesEnd)) out.push({ ...it, on, next: on === first });
  }
  out.sort((x, y) => x.on.localeCompare(y.on) || (x.allDay === y.allDay ? x.startsAt.slice(11).localeCompare(y.startsAt.slice(11)) : x.allDay ? -1 : 1));
  return { rows: out, failed: a.failed || b.failed };
}

export async function getCalendarItem(id: string): Promise<CalendarItem | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data, error } = await sb.from("calendar_items").select(COLS).eq("id", id).maybeSingle();
  if (error || !data) return null;
  return toItem(data as Row);
}

export type NewCalendarItem = {
  animalId: string | null; area: AreaSlug; kind: string; title: string; notes?: string | null;
  startsAt: string; allDay: boolean; repeatRule?: string | null; seriesEnd?: string | null;
  sourceKind?: string | null; sourceId?: string | null; barnId?: string | null;
};

export async function addCalendarItem(i: NewCalendarItem): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("calendar_items").insert({
    barn_id: i.barnId ?? null, animal_id: i.animalId, area: i.area, kind: i.kind, title: i.title, notes: i.notes ?? null,
    starts_at: i.startsAt, all_day: i.allDay, repeat_rule: i.repeatRule ?? null, series_end: i.seriesEnd ?? null,
    source_kind: i.sourceKind ?? null, source_id: i.sourceId ?? null, status: "open", visibility: "barn", created_by: userId,
  }).select("id").single();
  if (error || !data) return savedError(error, "addCalendarItem");
  return { ok: true, id: (data as { id: string }).id };
}

/**
 * Close an item (done or skipped). A repeating item moves on to its next date instead, and stays open
 * until its series ends.
 */
export async function closeCalendarItem(item: CalendarItem, status: "done" | "skipped", tz: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const r = parseRepeat(item.repeatRule);
  let patch: Record<string, unknown> = { status };
  if (r) {
    const first = ymdIn(item.startsAt, tz);
    const next = stepDate(first, r);
    const left = r.count ? r.count - 1 : undefined;
    const ended = (item.seriesEnd && next > item.seriesEnd) || left === 0;
    if (!ended) {
      const shift = new Date(item.startsAt).getTime() + (Date.parse(`${next}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`));
      patch = { starts_at: new Date(shift).toISOString(), repeat_rule: left ? item.repeatRule!.replace(/COUNT=\d+/, `COUNT=${left}`) : item.repeatRule };
    }
  }
  const { error } = await sb.from("calendar_items").update(patch).eq("id", item.id);
  if (error) return savedError(error, "closeCalendarItem");
  return { ok: true, id: item.id };
}

/** Move an open item to another day, keeping its time. */
export async function moveCalendarItem(item: CalendarItem, toYmd: string, tz: string): Promise<Saved> {
  const { sb } = await db();
  const from = ymdIn(item.startsAt, tz);
  const shift = new Date(item.startsAt).getTime() + (Date.parse(`${toYmd}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`));
  const { error } = await sb.from("calendar_items").update({ starts_at: new Date(shift).toISOString() }).eq("id", item.id);
  if (error) return savedError(error, "moveCalendarItem");
  return { ok: true, id: item.id };
}

export async function addReminders(itemId: string, beforeMinutes: number[], channel: "app" | "email" = "app"): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  if (!beforeMinutes.length) return { ok: true, id: itemId };
  const { error } = await sb.from("reminders").insert(beforeMinutes.map((m) => ({ calendar_item_id: itemId, user_id: userId, before_minutes: m, channel })));
  if (error) return savedError(error, "addReminders");
  return { ok: true, id: itemId };
}

/** How many open items each area has in [from, to], and the first one. For the All areas screen. */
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
