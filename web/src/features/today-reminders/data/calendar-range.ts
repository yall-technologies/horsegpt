import "server-only";
import type { AreaSlug } from "@/lib/areas";
import { db, loaded, type Loaded } from "@core/data/db";
import { shortCached } from "@core/data/user-cache";
import { cache } from "react";
import { eventDay } from "../domain/event-day";
import { CACHE_MS, ID_BATCH, MS_PER_DAY, RANGE_STEP_DAYS, type EventRow, type RangeRow, EVENT_COLS } from "./calendar-types";

const calStamp = cache(async () => {
  const { sb } = await db();
  const { data, error } = await sb.rpc("calendar_stamp");
  return { data, error };
});

export async function horsesOf(ids: string[], lead: Map<string, string | null>): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  for (const [id, a] of lead) out.set(id, a ? [a] : []);
  if (!ids.length) return out;
  const { sb } = await db();
  for (let i = 0; i < ids.length; i += ID_BATCH) {
    const { data, error } = await sb.from("calendar_event_animals").select("event_id,animal_id").in("event_id", ids.slice(i, i + ID_BATCH));
    if (error) { console.error("[care data] calendar_event_animals:", error.message); break; }
    for (const r of (data ?? []) as { event_id: string; animal_id: string }[]) {
      const cur = out.get(r.event_id) ?? [];
      if (!cur.includes(r.animal_id)) out.set(r.event_id, [...cur, r.animal_id]);
    }
  }
  return out;
}

async function rangeFresh(fromIso: string, toIso: string, areas?: AreaSlug[]): Promise<Loaded<RangeRow>> {
  const { sb } = await db();
  const rows: RangeRow[] = [];
  let failed = false;
  const step = RANGE_STEP_DAYS * MS_PER_DAY;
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

export async function range(fromIso: string, toIso: string, areas?: AreaSlug[]): Promise<Loaded<RangeRow>> {
  const { userId } = await db();
  const st = userId ? await calStamp() : null;
  if (!userId || !st || st.error || st.data == null) return rangeFresh(fromIso, toIso, areas);
  const key = `u:${userId}:cal:${String(st.data)}:${fromIso}:${toIso}:${(areas ?? []).join(",")}`;
  try {
    return await shortCached(key, CACHE_MS, async () => {
      const r = await rangeFresh(fromIso, toIso, areas);
      if (r.failed) throw new Error("calendar_range failed");
      return r;
    });
  } catch {
    return { rows: [], failed: true };
  }
}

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
    return await shortCached(key, CACHE_MS, async () => {
      const r = await call();
      if (r.error) throw Object.assign(new Error("calendar_range failed"), { r });
      return r;
    });
  } catch (e) {
    const r = (e as { r?: Awaited<ReturnType<typeof call>> }).r;
    return r ?? { data: null, error: { message: "calendar_range failed" } };
  }
}

type Saved = { tz: string | null; allDay: boolean };

/** The time zone each date was saved in, for screens that don't read whole calendar items. */
export async function eventZones(ids: string[]): Promise<Map<string, Saved>> {
  const { sb } = await db();
  const out = new Map<string, Saved>();
  for (let i = 0; i < ids.length; i += ID_BATCH) {
    const { data, error } = await sb.from("calendar_events").select("id,tz,all_day").in("id", ids.slice(i, i + ID_BATCH));
    if (error) { console.error("[care data] calendar_events zones:", error.message); break; }
    for (const e of (data ?? []) as { id: string; tz: string | null; all_day: boolean }[]) out.set(e.id, { tz: e.tz, allDay: e.all_day });
  }
  return out;
}

/** The day each row falls on: an all-day one in the zone it was saved in, a timed one on the viewer's clock. */
export async function daysOf<T extends { event_id: string; occurs_at: string; all_day: boolean }>(rows: T[], viewerTz: string): Promise<(T & { day: string })[]> {
  const zones = await eventZones([...new Set(rows.filter((r) => r.all_day).map((r) => r.event_id))]);
  return rows.map((r) => ({ ...r, day: eventDay(r.occurs_at, r.all_day, zones.get(r.event_id)?.tz, viewerTz) }));
}

export async function eventDetails(ids: string[]): Promise<Map<string, EventRow>> {
  const { sb } = await db();
  const out = new Map<string, EventRow>();
  for (let i = 0; i < ids.length; i += ID_BATCH) {
    const { data, error } = await sb.from("calendar_events").select(EVENT_COLS).in("id", ids.slice(i, i + ID_BATCH));
    if (error) { console.error("[care data] calendar_events:", error.message); break; }
    for (const e of (data ?? []) as EventRow[]) out.set(e.id, e);
  }
  return out;
}
