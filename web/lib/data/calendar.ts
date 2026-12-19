import "server-only";
import { isAreaSlug, type AreaSlug } from "@/lib/areas";
import { addDays, parseRepeat, todayIn, ymdIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";
import { shortCached } from "@core/data/user-cache";
import { cache } from "react";

// calendar_stamp() once per page request (Today, Calendar and Due soon each read the calendar).
const calStamp = cache(async () => {
  const { sb } = await db();
  const { data, error } = await sb.rpc("calendar_stamp");
  return { data, error };
});

// The one calendar. Backend: 20261216130000_horsegpt_barn_care.sql (schema horsegpt).
//   calendar_events: one row per item (repeat_freq none|hourly|daily|weekly|monthly|yearly, repeat_interval,
//     repeat_count, repeat_until, tz, status, source_table/source_id). Members insert their own rows.
//   calendar_range(p_from, p_to, p_barn, p_animals, p_areas) expands repeats into dates (at most 400 days a call)
//     with each date's own status (calendar_occurrences).
//   calendar_complete(p_event, p_occurs_at, p_action 'done'|'skip'|'move'|'reopen', p_move_to, ...) closes or moves
//     ONE date. Items the app makes have no record_kind, so the app writes the care record itself (no duplicates).
//   calendar_set_reminders(p_event, p_minutes[], p_channel) replaces my reminders on an item (event_reminders).

export type CalendarItem = {
  id: string; animalId: string | null; /** Every horse the item covers (animalId is the first). Empty = the whole barn. */ animalIds: string[]; area: AreaSlug; kind: string; title: string; notes: string | null;
  startsAt: string; allDay: boolean; repeatRule: string | null; seriesEnd: string | null;
  sourceKind: string | null; sourceId: string | null; status: "open" | "done" | "skipped";
  /** The date this occurrence was scheduled for (before any move): what calendar_complete needs. */
  occursAt: string;
};

/** One date of an item on the calendar (a repeating item has many). */
export type Occurrence = CalendarItem & { on: string; next: boolean };

type RangeRow = {
  event_id: string; occurs_at: string; original_at: string; title: string; kind: string; area_code: string; animal_id: string | null;
  status: string; all_day: boolean; repeat_freq: string; record_kind: string | null; notes: string | null;
};
type EventRow = {
  id: string; animal_id: string | null; area_code: string; kind: string; title: string; notes: string | null; starts_at: string; all_day: boolean;
  repeat_freq: string; repeat_interval: number; repeat_count: number | null; repeat_until: string | null; source_table: string | null; source_id: string | null; status: string;
};
const EVENT_COLS = "id,animal_id,area_code,kind,title,notes,starts_at,all_day,repeat_freq,repeat_interval,repeat_count,repeat_until,source_table,source_id,status";

const FREQ: Record<string, string> = { daily: "DAILY", weekly: "WEEKLY", monthly: "MONTHLY", yearly: "YEARLY" };
const toRule = (e: Pick<EventRow, "repeat_freq" | "repeat_interval" | "repeat_count">) =>
  FREQ[e.repeat_freq] ? `FREQ=${FREQ[e.repeat_freq]};INTERVAL=${e.repeat_interval ?? 1}${e.repeat_count ? `;COUNT=${e.repeat_count}` : ""}` : null;
const sourceKind = (t: string | null) => (t === "care_records" ? "care_record" : t);
const status = (s: string) => (s === "done" || s === "skipped" ? s : "open") as CalendarItem["status"];
const area = (a: string): AreaSlug => (isAreaSlug(a) ? a : "calendar");

export type CalendarFilter = { horseIds?: string[]; areas?: AreaSlug[] };

function matches(i: Pick<CalendarItem, "area" | "animalIds">, f: CalendarFilter) {
  if (f.areas?.length && !f.areas.includes(i.area)) return false;
  // Barn-wide items (no horse) show under every horse filter; an item for several horses shows when any one is picked.
  if (f.horseIds?.length && i.animalIds.length && !i.animalIds.some((h) => f.horseIds!.includes(h))) return false;
  return true;
}

// Every horse each item covers, by event id (lead horse first). Falls back to the lead horse when the list table isn't there yet.
async function horsesOf(ids: string[], lead: Map<string, string | null>): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  for (const [id, a] of lead) out.set(id, a ? [a] : []);
  if (!ids.length) return out;
  const { sb } = await db();
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await sb.from("calendar_event_animals").select("event_id,animal_id").in("event_id", ids.slice(i, i + 200));
    if (error) { console.error("[care data] calendar_event_animals:", error.message); break; }
    for (const r of (data ?? []) as { event_id: string; animal_id: string }[]) {
      const cur = out.get(r.event_id) ?? [];
      if (!cur.includes(r.animal_id)) out.set(r.event_id, [...cur, r.animal_id]);
    }
  }
  return out;
}

// calendar_range over any span (split into calls of at most 390 days).
// Load test Dec 16: calendar_range was 12% of database time (Today asks for a year back + a month ahead on every visit).
// calendar_stamp() changes whenever any calendar row (or a barn's horse list) changes, so a kept answer is only
// reused while nothing changed; it is also dropped after 60 s (horse names, barn roles).
async function range(fromIso: string, toIso: string, areas?: AreaSlug[]): Promise<Loaded<RangeRow>> {
  const { sb, userId } = await db();
  const st = userId ? await calStamp() : null;
  if (!userId || !st || st.error || st.data == null) return rangeFresh(fromIso, toIso, areas);
  const key = `u:${userId}:cal:${String(st.data)}:${fromIso}:${toIso}:${(areas ?? []).join(",")}`;
  try {
    return await shortCached(key, 60_000, async () => {
      const r = await rangeFresh(fromIso, toIso, areas);
      if (r.failed) throw new Error("calendar_range failed"); // never keep a failed answer
      return r;
    });
  } catch {
    return { rows: [], failed: true };
  }
}

/** calendar_range for any caller (barn team, shifts, medicine doses): same answer as sb.rpc("calendar_range", args),
 * kept per member while calendar_stamp() is unchanged (max 60 s). Never keeps a failed answer. Load test Dec 16 round 3:
 * these callers skipped the cache and calendar_range was 21% of database time. */
export async function calendarRangeCached(args: { p_from: string; p_to: string; p_barn: string | null; p_animals: string[] | null; p_areas: string[] | null }): Promise<{ data: unknown[] | null; error: { message: string; code?: string } | null }> {
  const { sb, userId } = await db();
  const call = async () => {
    const { data, error } = await sb.rpc("calendar_range", args);
    return { data: (data ?? null) as unknown[] | null, error: error ? { message: error.message, code: (error as { code?: string }).code } : null };
  };
  const st = userId ? await calStamp() : null;
  if (!userId || !st || st.error || st.data == null) return call();
  const key = `u:${userId}:calr:${String(st.data)}:${args.p_from}:${args.p_to}:${args.p_barn ?? ""}:${(args.p_animals ?? []).join(",")}:${(args.p_areas ?? []).join(",")}`;
  try {
    return await shortCached(key, 60_000, async () => {
      const r = await call();
      if (r.error) throw Object.assign(new Error("calendar_range failed"), { r });
      return r;
    });
  } catch (e) {
    const r = (e as { r?: Awaited<ReturnType<typeof call>> }).r;
    return r ?? { data: null, error: { message: "calendar_range failed" } };
  }
}

async function rangeFresh(fromIso: string, toIso: string, areas?: AreaSlug[]): Promise<Loaded<RangeRow>> {
  const { sb } = await db();
  const rows: RangeRow[] = [];
  let failed = false;
  const step = 390 * 86_400_000;
  for (let a = Date.parse(fromIso); a < Date.parse(toIso); a += step) {
    const b = Math.min(a + step, Date.parse(toIso));
    const { data, error } = await sb.rpc("calendar_range", {
      p_from: new Date(a).toISOString(), p_to: new Date(b).toISOString(), p_barn: null, p_animals: null, p_areas: areas?.length ? areas : null,
    });
    const out = loaded((data ?? []) as RangeRow[], error, "calendar_range");
    rows.push(...out.rows);
    failed ||= out.failed;
    if (out.failed) break;
  }
  return { rows, failed };
}

// Extra details the range doesn't return (repeat rule, series end, source), by event id.
async function eventDetails(ids: string[]): Promise<Map<string, EventRow>> {
  const { sb } = await db();
  const out = new Map<string, EventRow>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await sb.from("calendar_events").select(EVENT_COLS).in("id", ids.slice(i, i + 200));
    if (error) { console.error("[care data] calendar_events:", error.message); break; }
    for (const e of (data ?? []) as EventRow[]) out.set(e.id, e);
  }
  return out;
}

const LOOKBACK_DAYS = 365; // open dates older than this no longer count as overdue

/**
 * Open items with a date in [from, to] (YYYY-MM-DD in tz), repeating ones expanded, sorted by time.
 * Open dates before `from` (up to a year back) come back too when includeOverdue is set.
 * `next` marks each item's earliest open date: the one Done, Skip and Move act on.
 */
export async function listCalendar(from: string, to: string, tz: string, f: CalendarFilter = {}, opts: { includeOverdue?: boolean; limit?: number } = {}): Promise<Loaded<Occurrence>> {
  const { userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const today = todayIn(tz);
  // A day's edges in any zone are within 14 hours of UTC midnight. Always look back, so `next` is the true earliest open date.
  const lo = `${addDays(from < today ? from : today, -LOOKBACK_DAYS)}T00:00:00Z`;
  const hi = `${addDays(to, 2)}T00:00:00Z`;
  const res = await range(lo, hi, f.areas);
  const openAll = res.rows.filter((r) => status(r.status) === "open");
  const horses = await horsesOf([...new Set(openAll.map((r) => r.event_id))], new Map(openAll.map((r) => [r.event_id, r.animal_id])));
  const open = openAll.filter((r) => matches({ area: area(r.area_code), animalIds: horses.get(r.event_id) ?? [] }, f));
  open.sort((x, y) => x.original_at.localeCompare(y.original_at));
  const details = await eventDetails([...new Set(open.map((r) => r.event_id))]);
  const seen = new Set<string>();
  const out: Occurrence[] = [];
  for (const r of open) {
    const first = !seen.has(r.event_id);
    seen.add(r.event_id);
    const on = ymdIn(r.occurs_at, tz);
    if (on > to || (on < from && !opts.includeOverdue)) continue;
    const e = details.get(r.event_id);
    out.push({
      id: r.event_id, animalId: r.animal_id, animalIds: horses.get(r.event_id) ?? [], area: area(r.area_code), kind: r.kind, title: r.title, notes: r.notes,
      startsAt: r.occurs_at, allDay: r.all_day, repeatRule: e ? toRule(e) : null, seriesEnd: e?.repeat_until ?? null,
      sourceKind: sourceKind(e?.source_table ?? null), sourceId: e?.source_id ?? null, status: "open", occursAt: r.original_at,
      on, next: first,
    });
  }
  out.sort((x, y) => x.on.localeCompare(y.on) || (x.allDay === y.allDay ? x.startsAt.slice(11).localeCompare(y.startsAt.slice(11)) : x.allDay ? -1 : 1));
  return { rows: opts.limit ? out.slice(0, opts.limit) : out, failed: res.failed };
}

/** An item at its earliest open date (what Done, Skip and Move act on). Null when it has no open date left. */
export async function getCalendarItem(id: string): Promise<CalendarItem | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data, error } = await sb.from("calendar_events").select(EVENT_COLS).eq("id", id).maybeSingle();
  if (error || !data) return null;
  const e = data as EventRow;
  const tz = await getTz();
  const today = todayIn(tz);
  const from = `${addDays(today, -LOOKBACK_DAYS)}T00:00:00Z` > e.starts_at ? `${addDays(today, -LOOKBACK_DAYS)}T00:00:00Z` : e.starts_at;
  // Look up to two years ahead for the next open date.
  const res = await range(from, `${addDays(today, 730)}T00:00:00Z`, [area(e.area_code)]);
  const occ = res.rows.filter((r) => r.event_id === id && status(r.status) === "open").sort((x, y) => x.original_at.localeCompare(y.original_at))[0];
  if (!occ) return null;
  const horses = await horsesOf([id], new Map([[id, e.animal_id]]));
  return {
    id, animalId: e.animal_id, animalIds: horses.get(id) ?? [], area: area(e.area_code), kind: e.kind, title: e.title, notes: e.notes, startsAt: occ.occurs_at, allDay: e.all_day,
    repeatRule: toRule(e), seriesEnd: e.repeat_until, sourceKind: sourceKind(e.source_table), sourceId: e.source_id, status: "open", occursAt: occ.original_at,
  };
}

export type NewCalendarItem = {
  animalId: string | null; /** More horses on the same item (the first one is animalId). */ animalIds?: string[]; area: AreaSlug; kind: string; title: string; notes?: string | null;
  startsAt: string; allDay: boolean; repeatRule?: string | null; seriesEnd?: string | null;
  sourceKind?: string | null; sourceId?: string | null; barnId?: string | null;
  /** "private" = only me (a personal reminder). Default shared with the barn. */
  visibility?: "shared" | "private";
};

export async function addCalendarItem(i: NewCalendarItem): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const r = parseRepeat(i.repeatRule);
  const kind = /^[a-z_]{2,30}$/.test(i.kind) ? i.kind : "item";
  const horses = [...new Set([...(i.animalId ? [i.animalId] : []), ...(i.animalIds ?? [])])];
  const { data, error } = await sb.from("calendar_events").insert({
    barn_id: i.barnId ?? null, animal_id: horses[0] ?? null, area_code: i.area, kind, title: i.title.slice(0, 200), notes: i.notes ?? null,
    starts_at: i.startsAt, all_day: i.allDay, tz: await getTz(),
    repeat_freq: r ? r.freq.toLowerCase() : "none", repeat_interval: r?.interval ?? 1, repeat_count: r?.count ?? null, repeat_until: i.seriesEnd ?? null,
    source_table: i.sourceKind === "care_record" ? "care_records" : i.sourceKind ?? null, source_id: i.sourceId ?? null, visibility: i.visibility ?? "shared",
  }).select("id").single();
  if (error || !data) return savedError(error, "addCalendarItem");
  const id = (data as { id: string }).id;
  if (horses.length) {
    const { error: e2 } = await sb.from("calendar_event_animals").insert(horses.map((a) => ({ event_id: id, animal_id: a })));
    if (e2) {
      // The first horse is already on the item; only the extra horses are missing.
      console.error("[care data] calendar_event_animals insert:", e2.message);
      if (horses.length > 1) return { ok: false, error: "Saved for the first horse only. The other horses didn't save: try adding them again." };
    }
  }
  return { ok: true, id };
}

/** Close one date of an item (done or skipped). A repeating item stays open for its later dates. */
export async function closeCalendarItem(item: CalendarItem, s: "done" | "skipped", _tz?: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { error } = await sb.rpc("calendar_complete", { p_event: item.id, p_occurs_at: item.occursAt, p_action: s === "done" ? "done" : "skip" });
  if (error) return savedError(error, "closeCalendarItem");
  return { ok: true, id: item.id };
}

/** Move one open date to another day, keeping its time. */
export async function moveCalendarItem(item: CalendarItem, toYmd: string, tz: string): Promise<Saved> {
  const { sb } = await db();
  const from = ymdIn(item.startsAt, tz);
  const shift = new Date(item.startsAt).getTime() + (Date.parse(`${toYmd}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`));
  const { error } = await sb.rpc("calendar_complete", { p_event: item.id, p_occurs_at: item.occursAt, p_action: "move", p_move_to: new Date(shift).toISOString() });
  if (error) return savedError(error, "moveCalendarItem");
  return { ok: true, id: item.id };
}

/** Rename an item (every date of it). Row security decides who may change it. */
export async function renameCalendarItem(id: string, title: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("calendar_events").update({ title: title.slice(0, 200) }).eq("id", id).select("id");
  if (error) return savedError(error, "renameCalendarItem");
  if (!data?.length) return { ok: false, error: "You can't change that item. Only the person who added it, or someone who can edit the horse, can." };
  return { ok: true, id };
}

/** Take an item off the calendar (every date). Archived as 'cancelled', never deleted, so it can be brought back. */
export async function cancelCalendarItem(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("calendar_events").update({ status: "cancelled" }).eq("id", id).select("id");
  if (error) return savedError(error, "cancelCalendarItem");
  if (!data?.length) return { ok: false, error: "You can't remove that item. Only the person who added it, or someone who can edit the horse, can." };
  return { ok: true, id };
}

/** Bring a removed item back. */
export async function restoreCalendarItem(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("calendar_events").update({ status: "open" }).eq("id", id).eq("status", "cancelled").select("id");
  if (error) return savedError(error, "restoreCalendarItem");
  if (!data?.length) return { ok: false, error: "That item is already back, or you can't change it." };
  return { ok: true, id };
}

/** Add reminders to an item (keeps the ones already set on that channel). */
export async function addReminders(itemId: string, beforeMinutes: number[], channel: "app" | "email" = "app"): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  if (!beforeMinutes.length) return { ok: true, id: itemId };
  const { data: have } = await sb.from("event_reminders").select("minutes_before").eq("event_id", itemId).eq("user_id", userId).eq("channel", channel);
  const minutes = [...new Set([...((have ?? []) as { minutes_before: number }[]).map((r) => r.minutes_before), ...beforeMinutes.map((m) => Math.max(0, Math.min(525600, Math.round(m))))])];
  const { error } = await sb.rpc("calendar_set_reminders", { p_event: itemId, p_minutes: minutes, p_channel: channel });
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
