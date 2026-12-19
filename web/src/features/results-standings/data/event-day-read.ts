import "server-only";
import { supabaseServer } from "@core/supabase/server";
import type { ScheduleItem } from "../domain/arena-day";

// W34 and W35 reads: my entries (the Events app's my_entries function), the events they belong to, each event's
// program, live streams and producer updates, and the placings posted so far in my classes. Row security decides
// every row. Events owns these tables; StatBook only reads them (join-up: switch to Events' door when it exists).
export type DayEntry = { entry_id: string; event_id: string; event_name: string; starts_on: string | null; class_id: string; class_name: string | null;
  horse_name: string | null; rider_name: string | null; status: string; back_number: string | null; draw_position: number | null; ride_at: string | null };
export type DayEvent = { id: string; name: string; venue: string | null; city: string | null; state: string | null; lat: number | null; lng: number | null;
  starts_on: string | null; ends_on: string | null; arena_status: string | null; arena_note: string | null; arena_status_at: string | null };
export type Stream = { id: string; event_id: string; title: string | null; url: string; kind: string | null; is_live: boolean };
export type Update = { id: string; event_id: string; kind: string; message: string | null; created_at: string };
export type Posted = { class_id: string; entry_id: string | null; place: number | null; time_text: string | null; created_at: string };

const EVENT = "id,name,venue,city,state,lat,lng,starts_on,ends_on,arena_status,arena_note,arena_status_at";
const covers = (e: DayEvent, day: string) => (e.starts_on ?? "") <= day && day <= (e.ends_on ?? e.starts_on ?? "");

// Everything for one or more events: head, program, streams, newest updates.
export async function eventsDay(ids: string[], updates: number) {
  const sb = await supabaseServer();
  if (!ids.length) return { ok: true, events: [] as DayEvent[], program: [] as (ScheduleItem & { event_id: string })[], streams: [] as Stream[], updates: [] as Update[] };
  const [ev, pr, st, up] = await Promise.all([
    sb.from("events").select(EVENT).in("id", ids),
    sb.from("event_schedule").select("id,event_id,class_id,label,arena,starts_at").in("event_id", ids).order("starts_at"),
    sb.from("event_streams").select("id,event_id,title,url,kind,is_live").in("event_id", ids).order("starts_at"),
    sb.from("event_updates").select("id,event_id,kind,message,created_at").in("event_id", ids).order("created_at", { ascending: false }).limit(updates),
  ]);
  return {
    ok: !ev.error && !pr.error && !st.error && !up.error,
    events: (ev.data ?? []) as DayEvent[], program: (pr.data ?? []) as (ScheduleItem & { event_id: string })[],
    streams: (st.data ?? []) as Stream[], updates: (up.data ?? []) as Update[],
  };
}

// My entries at events running today, plus what has posted in their classes.
export async function myDay(today: string, postedRows: number) {
  const sb = await supabaseServer();
  const me = await sb.rpc("my_entries" as never);
  const all = ((me.data ?? []) as DayEntry[]).filter((e) => e.status !== "scratched");
  const ev = all.length ? await sb.from("events").select(EVENT).in("id", [...new Set(all.map((e) => e.event_id))]) : { data: [], error: null };
  const live = new Set(((ev.data ?? []) as DayEvent[]).filter((e) => covers(e, today)).map((e) => e.id));
  const entries = all.filter((e) => live.has(e.event_id) || e.ride_at?.slice(0, today.length) === today);
  const classes = [...new Set(entries.map((e) => e.class_id))];
  const posted = classes.length
    ? await sb.from("results").select("class_id,entry_id,place,time_text,created_at").in("class_id", classes).order("created_at", { ascending: false }).limit(postedRows)
    : { data: [], error: null };
  const upcoming = all.filter((e) => (e.starts_on ?? "") > today).sort((a, b) => (a.starts_on ?? "").localeCompare(b.starts_on ?? ""));
  return { ok: !me.error && !ev.error && !posted.error, entries, upcoming, posted: (posted.data ?? []) as Posted[] };
}
