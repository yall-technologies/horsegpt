import "server-only";
import { db, loaded } from "@core/data/db";
import type { MyRun } from "../domain/season";

const MOST = 1000;
export type OutsideEntry = {
  id: string; event_id: string | null; event_name: string; starts_on: string; place: string | null; class_name: string | null; animal_id: string | null; horse_name: string | null; rider_name: string | null;
  fee_cents: number | null; status: string; run_at: string | null; draw_position: number | null; confirmation: string | null; note: string | null; events?: { slug: string } | null;
};
export type MyShift = { id: string; role: string; starts_at: string; ends_at: string; events: { name: string; slug: string; timezone: string | null } | null };
type Row = {
  id: string; event_id: string; horse_name: string | null; rider_name: string | null; status: string; fee_cents: number; back_number: string | null; draw_position: number | null; ride_at: string | null;
  classes: { name: string } | null; animals: { name: string } | null;
  events: { slug: string; name: string; starts_on: string; ends_on: string | null; venue: string | null; city: string | null; state: string | null; timezone: string | null } | null;
};
const EVENT = "events(slug,name,starts_on,ends_on,venue,city,state,timezone)";

export async function myRecord() {
  const { sb, userId } = await db();
  const me = userId ?? "";
  const [here, outside, shifts] = await Promise.all([
    sb.from("entries").select(`id,event_id,horse_name,rider_name,status,fee_cents,back_number,draw_position,ride_at,classes(name),animals(name),${EVENT}`).eq("entrant_id", me).order("created_at", { ascending: false }).limit(MOST),
    sb.from("outside_entries").select("id,event_id,event_name,starts_on,place,class_name,animal_id,horse_name,rider_name,fee_cents,status,run_at,draw_position,confirmation,note,events(slug)").eq("user_id", me).order("starts_on", { ascending: false }).limit(MOST),
    sb.from("volunteer_shifts").select("id,role,starts_at,ends_at,events(name,slug,timezone)").eq("volunteer_id", me).order("starts_at", { ascending: false }).limit(MOST),
  ]);
  const h = loaded(here.data as unknown as Row[] | null, here.error, "myRecord"), o = loaded(outside.data as OutsideEntry[] | null, outside.error, "outsideEntries"), v = loaded(shifts.data as unknown as MyShift[] | null, shifts.error, "myShifts");
  const runs: MyRun[] = [
    ...h.rows.flatMap((r) => (r.events ? [{
      id: r.id, from: "here" as const, event_id: r.event_id, event: r.events.name, slug: r.events.slug, starts_on: r.events.starts_on, ends_on: r.events.ends_on, place: [r.events.venue, r.events.city, r.events.state].filter(Boolean).join(", ") || null,
      tz: r.events.timezone, class_name: r.classes?.name ?? null, horse: r.horse_name ?? r.animals?.name ?? null, rider: r.rider_name, status: r.status, fee_cents: Number(r.fee_cents), draw: r.draw_position, run_at: r.ride_at, back_number: r.back_number,
    }] : [])),
    ...o.rows.map((r) => ({
      id: r.id, from: "outside" as const, event_id: r.event_id, event: r.event_name, slug: r.events?.slug ?? null, starts_on: r.starts_on, ends_on: null, place: r.place, tz: null, class_name: r.class_name, horse: r.horse_name,
      rider: r.rider_name, status: r.status, fee_cents: r.fee_cents, draw: r.draw_position, run_at: r.run_at, back_number: null,
    })),
  ];
  return { runs, outside: new Map(o.rows.map((r) => [r.id, r])), shifts: v.rows, failed: h.failed || o.failed || v.failed };
}
