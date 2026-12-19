import "server-only";
import { randomUUID } from "node:crypto";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";
import { forgetCached, shortCached } from "@core/data/user-cache";
import { slugify, type PaperRecord, type PlanStep } from "@/lib/events-core";
import type { DraftFromFlyer } from "@features/uploads-documents";
import { myHorsesRpc } from "./horses";

// Member side of events, on the HorseGPT APP tables (schema horsegpt; see migration 20261216120000):
// events, classes, class_divisions, event_extras, entries, entry_extras, stall_bookings, event_schedule, event_updates,
// event_sponsors, volunteer_shifts, event_rsvps, show_day_plans, watches, and the functions event_search, my_entries,
// my_event_total, volunteer_take, volunteer_drop, live_class_board, event_draw_list, show_day_steps.
// Every call acts as the signed-in member, so row security decides what they see and change.

export type EventHit = {
  id: string; slug: string; name: string; kind: string; starts_on: string; ends_on: string | null; venue: string | null; city: string | null;
  state: string | null; lat: number | null; lng: number | null; entries_close_at: string | null; status: string; status_tag: string; distance_km: number | null;
};
export type SearchOpts = { q?: string; from?: string | null; to?: string | null; state?: string | null; lat?: number | null; lng?: number | null; radiusKm?: number | null; kind?: string | null; limit?: number };

const num = (v: unknown) => (v == null || v === "" ? null : Number(v));

export async function searchEvents(o: SearchOpts): Promise<Loaded<EventHit>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.rpc("event_search", {
    p_q: o.q?.trim() ? o.q.trim().slice(0, 80) : null, p_from: o.from ?? null, p_to: o.to ?? null, p_state: o.state || null,
    p_lat: o.lat ?? null, p_lng: o.lng ?? null, p_radius_km: o.lat != null && o.lng != null ? o.radiusKm ?? null : null,
    p_kind: o.kind || null, p_limit: o.limit ?? 60,
  });
  const out = loaded((data ?? []) as EventHit[], error, "searchEvents");
  return { ...out, rows: out.rows.map((r) => ({ ...r, lat: num(r.lat), lng: num(r.lng), distance_km: num(r.distance_km) })) };
}

export type MyEntry = {
  entry_id: string; event_id: string; event_name: string; starts_on: string; class_id: string; class_name: string; horse_name: string | null;
  rider_name: string | null; status: string; fee_cents: number; back_number: string | null; draw_position: number | null; ride_at: string | null;
  entries_close_at: string | null; payment_link: string | null;
};
export async function myEntries(): Promise<Loaded<MyEntry>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  // Kept 30 s per member (load test Dec 16: my_entries was 18% of database time); entering or changing an entry forgets it.
  let res: { data: unknown; error: Parameters<typeof loaded>[1] };
  try {
    res = { data: await shortCached(entriesKey(userId), 30_000, async () => {
      const { data, error } = await sb.rpc("my_entries");
      if (error) throw error;
      return data ?? [];
    }), error: null };
  } catch (e) {
    res = { data: [], error: e as Parameters<typeof loaded>[1] };
  }
  const out = loaded((res.data ?? []) as MyEntry[], res.error, "myEntries");
  return { ...out, rows: out.rows.map((r) => ({ ...r, fee_cents: Number(r.fee_cents) })) };
}

const entriesKey = (userId: string) => `u:${userId}:entries`;
/** Forget a member's cached entry list (after they enter, change or scratch). */
export function forgetMyEntries(userId: string | null | undefined) { if (userId) forgetCached(entriesKey(userId)); }

export type DraftEvent = { id: string; slug: string; name: string; starts_on: string; created_at: string };
export async function myDrafts(): Promise<Loaded<DraftEvent>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("events").select("id,slug,name,starts_on,created_at").eq("owner_id", userId).eq("status", "draft")
    .order("created_at", { ascending: false }).limit(50);
  return loaded((data ?? []) as DraftEvent[], error, "myDrafts");
}

// ---------- One event ----------

export type EventFull = {
  id: string; owner_id: string; slug: string; name: string; kind: string; disciplines: string[]; starts_on: string; ends_on: string | null;
  venue: string | null; city: string | null; state: string | null; lat: number | null; lng: number | null; timezone: string | null;
  entries_open_at: string | null; entries_close_at: string | null; status: string; about: string | null; flyer_path: string | null;
  venue_map_path: string | null; payment_link: string | null; contact: string | null; added_money_cents: number;
  arena_status: string | null; arena_note: string | null; arena_status_at: string | null;
};
const EVENT_COLS = "id,owner_id,slug,name,kind,disciplines,starts_on,ends_on,venue,city,state,lat,lng,timezone,entries_open_at,entries_close_at,status,about,flyer_path,venue_map_path,payment_link,contact,added_money_cents,arena_status,arena_note,arena_status_at";

export type ClassRow = {
  id: string; name: string; discipline: string | null; kind: string; division_count: number; entry_fee_cents: number; office_fee_cents: number;
  added_money_cents: number; payback_pct: number | null; places_paid: number | null; go_rounds: number; sort: number; starts_at: string | null;
  status: string; show_on_horsegpt: boolean; max_horses_per_rider: number | null;
};
export type Division = { id: string; class_id: string; division: string; sort: number; purse_cents: number | null; payout_pcts: number[] };
export type Extra = { id: string; kind: string; label: string; price_cents: number; per_night: boolean; qty_available: number | null };
export type ScheduleRow = { id: string; class_id: string | null; starts_at: string; label: string; arena: string | null };
export type UpdateRow = { id: string; class_id: string | null; kind: string; message: string | null; created_at: string };
export type Sponsor = { id: string; name: string; website: string | null; level: string | null; thanks_text: string | null };
export type Shift = { id: string; role: string; starts_at: string; ends_at: string; volunteer_id: string | null; status: string; note: string | null };
export type Entry = {
  id: string; class_id: string; animal_id: string | null; horse_name: string | null; rider_name: string | null; status: string; fee_cents: number;
  back_number: string | null; draw_position: number | null; ride_at: string | null; start_pref: string; notes: string | null; created_at: string;
};
export type EntryExtra = { id: string; event_extra_id: string; entry_id: string | null; qty: number; price_cents: number };
export type StallBooking = {
  id: string; event_extra_id: string | null; kind: string; arrive_on: string; depart_on: string; qty: number; animal_id: string | null;
  status: string; stall_label: string | null; note: string | null;
};
export type Total = { entries_cents: number; extras_cents: number; stalls_cents: number; total_cents: number };
export type Rsvp = { status: string; guests: number };
export type Plan = { id: string; entry_id: string | null; animal_id: string | null; run_at: string; steps: PlanStep[]; notes: string | null };
export type DrawRow = { draw_position: number; ride_at: string | null; drag_before: boolean; back_number: string | null; rider_name: string; horse_name: string; entry_status: string };
export type BoardRow = {
  slot: string; draw_position: number | null; rider_name: string; horse_name: string; division: string | null; place: number | null; place_label: string | null;
  time_seconds: number | null; time_text: string | null; no_time_code: string | null; gap_seconds: number | null; time_to_beat: number | null;
};
export type Live = { classId: string; draw: DrawRow[]; board: BoardRow[] | null };

export type EventPage = {
  event: EventFull; mine: boolean; classes: ClassRow[]; divisions: Division[]; extras: Extra[]; schedule: ScheduleRow[]; updates: UpdateRow[];
  sponsors: Sponsor[]; shifts: Shift[]; entries: Entry[]; entryExtras: EntryExtra[]; stalls: StallBooking[]; total: Total | null; rsvp: Rsvp | null;
  watching: boolean; plans: Plan[]; live: Live[]; failed: boolean; userId: string;
};

export async function getEventPage(slug: string): Promise<{ page: EventPage | null; failed: boolean }> {
  if (!/^[a-z0-9-]{3,90}$/.test(slug)) return { page: null, failed: false };
  const { sb, userId } = await db();
  if (!userId) return { page: null, failed: false };
  const ev = await sb.from("events").select(EVENT_COLS).eq("slug", slug).maybeSingle();
  if (ev.error) return { page: null, failed: loaded([], ev.error, "getEvent").failed };
  if (!ev.data) return { page: null, failed: false };
  const event = { ...(ev.data as EventFull), lat: num(ev.data.lat), lng: num(ev.data.lng), added_money_cents: Number(ev.data.added_money_cents) };
  const id = event.id;
  const [classes, extras, schedule, updates, sponsors, shifts, entries, entryExtras, stalls, total, rsvp, watch, plans] = await Promise.all([
    sb.from("classes").select("id,name,discipline,kind,division_count,entry_fee_cents,office_fee_cents,added_money_cents,payback_pct,places_paid,go_rounds,sort,starts_at,status,show_on_horsegpt,max_horses_per_rider")
      .eq("event_id", id).is("revoked_at", null).order("sort").order("name").limit(300),
    sb.from("event_extras").select("id,kind,label,price_cents,per_night,qty_available").eq("event_id", id).order("sort").limit(100),
    sb.from("event_schedule").select("id,class_id,starts_at,label,arena").eq("event_id", id).order("starts_at").order("sort").limit(300),
    sb.from("event_updates").select("id,class_id,kind,message,created_at").eq("event_id", id).order("created_at", { ascending: false }).limit(12),
    sb.from("event_sponsors").select("id,name,website,level,thanks_text").eq("event_id", id).order("sort").limit(60),
    sb.from("volunteer_shifts").select("id,role,starts_at,ends_at,volunteer_id,status,note").eq("event_id", id).order("starts_at").limit(200),
    sb.from("entries").select("id,class_id,animal_id,horse_name,rider_name,status,fee_cents,back_number,draw_position,ride_at,start_pref,notes,created_at,animals(name)")
      .eq("event_id", id).eq("entrant_id", userId).order("created_at").limit(200),
    sb.from("entry_extras").select("id,event_extra_id,entry_id,qty,price_cents").eq("event_id", id).eq("entrant_id", userId).limit(100),
    sb.from("stall_bookings").select("id,event_extra_id,kind,arrive_on,depart_on,qty,animal_id,status,stall_label,note").eq("event_id", id).eq("owner_id", userId).order("created_at").limit(50),
    sb.rpc("my_event_total", { p_event: id }),
    sb.from("event_rsvps").select("status,guests").eq("event_id", id).eq("user_id", userId).maybeSingle(),
    sb.from("watches").select("id").eq("owner_id", userId).eq("target_kind", "event").eq("event_id", id).maybeSingle(),
    sb.from("show_day_plans").select("id,entry_id,animal_id,run_at,steps,notes").eq("event_id", id).eq("owner_id", userId).order("run_at").limit(20),
  ]);
  const cl = loaded((classes.data ?? []) as ClassRow[], classes.error, "classes");
  const classIds = cl.rows.map((c) => c.id);
  const divs = classIds.length
    ? await sb.from("class_divisions").select("id,class_id,division,sort,purse_cents,payout_pcts").in("class_id", classIds).order("sort")
    : { data: [], error: null };
  const live: Live[] = [];
  const drawn = cl.rows.filter((c) => ["drawn", "running", "results_in", "final"].includes(c.status));
  await Promise.all(drawn.map(async (c) => {
    const [draw, board] = await Promise.all([
      sb.rpc("event_draw_list", { p_class: c.id }),
      c.show_on_horsegpt ? sb.rpc("live_class_board", { p_class: c.id }) : Promise.resolve({ data: null, error: null }),
    ]);
    live.push({
      classId: c.id, draw: draw.error ? [] : (draw.data ?? []) as DrawRow[],
      board: board.error || !board.data ? null : (board.data as BoardRow[]).map((b) => ({ ...b, time_seconds: num(b.time_seconds), gap_seconds: num(b.gap_seconds), time_to_beat: num(b.time_to_beat) })),
    });
  }));
  const parts = [cl, loaded(extras.data as Extra[] | null, extras.error, "extras"), loaded(schedule.data as ScheduleRow[] | null, schedule.error, "schedule"),
    loaded(updates.data as UpdateRow[] | null, updates.error, "updates"), loaded(sponsors.data as Sponsor[] | null, sponsors.error, "sponsors"),
    loaded(shifts.data as Shift[] | null, shifts.error, "shifts"), loaded(entries.data as Entry[] | null, entries.error, "entries"),
    loaded(stalls.data as StallBooking[] | null, stalls.error, "stalls")];
  const t = (total.data as Total[] | null)?.[0];
  return {
    failed: false,
    page: {
      event, mine: event.owner_id === userId, userId,
      classes: cl.rows.map((c) => ({ ...c, entry_fee_cents: Number(c.entry_fee_cents), office_fee_cents: Number(c.office_fee_cents), added_money_cents: Number(c.added_money_cents), payback_pct: num(c.payback_pct) })),
      divisions: ((divs.data ?? []) as Division[]).map((d) => ({ ...d, purse_cents: num(d.purse_cents), payout_pcts: (d.payout_pcts ?? []).map(Number) })),
      extras: ((extras.data ?? []) as Extra[]).map((x) => ({ ...x, price_cents: Number(x.price_cents) })),
      schedule: (schedule.data ?? []) as ScheduleRow[], updates: (updates.data ?? []) as UpdateRow[], sponsors: (sponsors.data ?? []) as Sponsor[],
      shifts: (shifts.data ?? []) as Shift[],
      entries: ((entries.data ?? []) as unknown as (Entry & { animals: { name: string } | null })[]).map(({ animals, ...e }) => ({ ...e, horse_name: e.horse_name ?? animals?.name ?? null, fee_cents: Number(e.fee_cents) })),
      entryExtras: ((entryExtras.data ?? []) as EntryExtra[]).map((x) => ({ ...x, price_cents: Number(x.price_cents) })),
      stalls: (stalls.data ?? []) as StallBooking[],
      total: t ? { entries_cents: Number(t.entries_cents), extras_cents: Number(t.extras_cents), stalls_cents: Number(t.stalls_cents), total_cents: Number(t.total_cents) } : null,
      rsvp: (rsvp.data as Rsvp | null) ?? null, watching: Boolean(watch.data), plans: (plans.data ?? []) as Plan[],
      live: classIds.length ? live.sort((a, b) => classIds.indexOf(a.classId) - classIds.indexOf(b.classId)) : [],
      failed: parts.some((p) => p.failed),
    },
  };
}

/** A file on the event (flyer or venue map): a short-lived link when the member may read it. */
export async function eventFileUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  if (/^https:\/\//.test(path)) return path;
  const { sb } = await db();
  for (const bucket of ["photos", "records"]) {
    const { data } = await sb.storage.from(bucket).createSignedUrl(path, 60 * 30);
    if (data?.signedUrl) return data.signedUrl;
  }
  return null;
}

// ---------- Horses and papers ----------

export type MyHorse = { id: string; name: string; barn_name: string | null };
export async function myHorses(): Promise<Loaded<MyHorse>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await myHorsesRpc();
  return loaded(((data ?? []) as MyHorse[]).map((h) => ({ id: h.id, name: h.name, barn_name: h.barn_name })), error, "myHorses");
}

/** Coggins and health certificates on file for these horses (care records, Travel area). */
export async function papersFor(horseIds: string[]): Promise<Loaded<PaperRecord & { animalId: string }>> {
  if (!horseIds.length) return { rows: [], failed: false };
  const { sb } = await db();
  const { data, error } = await sb.from("care_records").select("animal_id,kind,occurred_on,expires_on")
    .in("animal_id", horseIds.slice(0, 100)).in("kind", ["coggins", "health_certificate"]).order("occurred_on", { ascending: false }).limit(500);
  const out = loaded((data ?? []) as { animal_id: string; kind: string; occurred_on: string; expires_on: string | null }[], error, "papersFor");
  return { failed: out.failed, rows: out.rows.map((r) => ({ animalId: r.animal_id, kind: r.kind, occurredOn: r.occurred_on, expiresOn: r.expires_on })) };
}

// ---------- Writes ----------

const err = (e: { code?: string; message?: string } | null, where: string, map: [RegExp, string][] = []): { ok: false; error: string } => {
  const msg = e?.message ?? "";
  for (const [re, text] of map) if (re.test(msg)) return { ok: false, error: text };
  return savedError(e, where);
};
const ENTRY_ERRORS: [RegExp, string][] = [
  [/HG_ENTRIES_CLOSED/, "Entries aren't open for that class right now."],
  [/HG_MAX_HORSES: (\d+)/, "That rider already has the most horses allowed in this class."],
  [/HG_OFFICE_ONLY/, "Only the show office can change that. Ask them at the office."],
  [/row-level security/, "You can't enter that horse. Enter a horse you own or ride."],
];

export async function enterClass(i: { eventId: string; classId: string; animalId: string | null; horseName: string | null; riderName: string | null; startPref: string; notes: string | null }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to enter." };
  // Keep the horse's name on the entry too: the office's check-in, draw, live board and scored results read entries.horse_name.
  let horseName = i.horseName;
  if (i.animalId && !horseName) {
    const { data: a } = await sb.from("animals").select("name, barn_name").eq("id", i.animalId).maybeSingle();
    const row = a as { name: string | null; barn_name: string | null } | null;
    horseName = row?.name || row?.barn_name || null;
  }
  const { data, error } = await sb.from("entries").insert({
    event_id: i.eventId, class_id: i.classId, animal_id: i.animalId, horse_name: horseName, rider_name: i.riderName,
    start_pref: i.startPref, notes: i.notes,
  }).select("id").single();
  if (error || !data) return err(error, "enterClass", ENTRY_ERRORS);
  forgetMyEntries(userId);
  return { ok: true, id: (data as { id: string }).id };
}

export async function changeEntry(id: string, patch: { rider_name?: string | null; horse_name?: string | null; start_pref?: string; notes?: string | null; status?: "scratched" }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("entries").update(patch).eq("id", id).eq("entrant_id", userId).select("id");
  if (error) return err(error, "changeEntry", ENTRY_ERRORS);
  if (!data?.length) return { ok: false, error: "That entry wasn't found." };
  forgetMyEntries(userId);
  return { ok: true, id };
}

export async function addEntryExtra(eventId: string, extraId: string, qty: number, entryId: string | null): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("entry_extras").insert({ event_id: eventId, event_extra_id: extraId, qty, entry_id: entryId }).select("id").single();
  if (error || !data) return err(error, "addEntryExtra", [[/HG_BAD_EXTRA/, "That extra isn't offered at this event."]]);
  return { ok: true, id: (data as { id: string }).id };
}
export async function removeEntryExtra(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { error } = await sb.from("entry_extras").delete().eq("id", id).eq("entrant_id", userId);
  return error ? err(error, "removeEntryExtra") : { ok: true, id };
}

export async function bookStall(i: { eventId: string; extraId: string; kind: "stall" | "rv"; arrive: string; depart: string; qty: number; animalId: string | null; note: string | null }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to book." };
  const { data, error } = await sb.from("stall_bookings").insert({
    event_id: i.eventId, event_extra_id: i.extraId, kind: i.kind, arrive_on: i.arrive, depart_on: i.depart, qty: i.qty, animal_id: i.animalId, note: i.note,
  }).select("id").single();
  if (error || !data) return err(error, "bookStall", [[/HG_EVENT_CLOSED/, "This event isn't taking bookings right now."], [/stall_bookings_dates/, "The leave day must be on or after the arrive day."]]);
  return { ok: true, id: (data as { id: string }).id };
}
export async function cancelStall(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("stall_bookings").update({ status: "cancelled" }).eq("id", id).eq("owner_id", userId).select("id");
  if (error) return err(error, "cancelStall", [[/HG_OFFICE_ONLY/, "Only the show office can change that booking now."]]);
  return data?.length ? { ok: true, id } : { ok: false, error: "That booking wasn't found." };
}

export async function shift(id: string, take: boolean): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { error } = await sb.rpc(take ? "volunteer_take" : "volunteer_drop", { p_shift: id });
  if (error) return err(error, "shift", [[/HG_TAKEN/, "Someone just took that shift. Pick another one."], [/HG_NOT_FOUND/, "That isn't your shift."]]);
  return { ok: true, id };
}

export async function setRsvp(eventId: string, status: "going" | "maybe" | "not_going", guests: number): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const up = await sb.from("event_rsvps").update({ status, guests }).eq("event_id", eventId).eq("user_id", userId).select("event_id");
  if (up.error) return err(up.error, "setRsvp");
  if (up.data?.length) return { ok: true, id: eventId };
  const { error } = await sb.from("event_rsvps").insert({ event_id: eventId, status, guests });
  return error ? err(error, "setRsvp") : { ok: true, id: eventId };
}

export async function setWatch(eventId: string, on: boolean): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  if (on) {
    const { error } = await sb.from("watches").insert({ target_kind: "event", event_id: eventId, alert_kinds: ["up_next", "results", "draw", "entries_close"], channel: "app" });
    if (error && error.code !== "23505") return err(error, "watch");
  } else {
    const { error } = await sb.from("watches").delete().eq("owner_id", userId).eq("target_kind", "event").eq("event_id", eventId);
    if (error) return err(error, "unwatch");
  }
  return { ok: true, id: eventId };
}

export async function savePlan(i: { eventId: string; entryId: string | null; animalId: string | null; runAt: string; haul: number; warmup: number; tack: number; feedHours: number; notes: string | null }): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const steps = await sb.rpc("show_day_steps", { p_run_at: i.runAt, p_haul_minutes: i.haul, p_warmup_minutes: i.warmup, p_tack_minutes: i.tack, p_feed_hours_before: i.feedHours });
  if (steps.error) return err(steps.error, "show_day_steps");
  const { data, error } = await sb.from("show_day_plans").insert({
    event_id: i.eventId, entry_id: i.entryId, animal_id: i.animalId, run_at: i.runAt, steps: steps.data ?? [], notes: i.notes,
  }).select("id").single();
  if (error || !data) return err(error, "savePlan");
  return { ok: true, id: (data as { id: string }).id };
}
export async function deletePlan(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { error } = await sb.from("show_day_plans").delete().eq("id", id).eq("owner_id", userId);
  return error ? err(error, "deletePlan") : { ok: true, id };
}
export async function getPlan(id: string): Promise<(Plan & { event_name: string | null; venue: string | null }) | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data } = await sb.from("show_day_plans").select("id,entry_id,animal_id,run_at,steps,notes,events(name,venue,city,state)").eq("id", id).maybeSingle();
  if (!data) return null;
  const e = (data as unknown as { events: { name: string; venue: string | null; city: string | null; state: string | null } | null }).events;
  return { ...(data as unknown as Plan), event_name: e?.name ?? null, venue: e ? [e.venue, e.city, e.state].filter(Boolean).join(", ") || null : null };
}

// ---------- Gate pass ----------

export type GatePass = { entry: Entry & { class_name: string }; event: { name: string; slug: string; starts_on: string; ends_on: string | null; venue: string | null; timezone: string | null } };
export async function gatePasses(slug: string): Promise<{ rows: GatePass[]; failed: boolean; found: boolean }> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false, found: false };
  const ev = await sb.from("events").select("id,name,slug,starts_on,ends_on,venue,timezone").eq("slug", slug).maybeSingle();
  if (ev.error) return { rows: [], failed: true, found: false };
  if (!ev.data) return { rows: [], failed: false, found: false };
  const { data, error } = await sb.from("entries")
    .select("id,class_id,animal_id,horse_name,rider_name,status,fee_cents,back_number,draw_position,ride_at,start_pref,notes,created_at,classes(name,sort),animals(name)")
    .eq("event_id", ev.data.id).eq("entrant_id", userId).not("status", "in", "(scratched,cancelled)").order("created_at").limit(50);
  if (error) return { rows: [], failed: true, found: true };
  type Row = Entry & { classes: { name: string } | null; animals: { name: string } | null };
  return {
    found: true, failed: false,
    rows: ((data ?? []) as unknown as Row[]).map(({ classes, animals, ...e }) => ({ entry: { ...e, horse_name: e.horse_name ?? animals?.name ?? null, fee_cents: Number(e.fee_cents), class_name: classes?.name ?? "Class" }, event: ev.data as GatePass["event"] })),
  };
}

// ---------- Flyer import: a draft event only the member sees ----------

export async function createDraftFromFlyer(d: DraftFromFlyer, flyerPath: string | null): Promise<Saved<{ id: string; slug: string }>> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const slug = slugify(d.name, randomUUID());
  const { data, error } = await sb.from("events").insert({
    name: d.name.length >= 2 ? d.name : "Event from flyer", slug, kind: d.kind, starts_on: d.startsOn, ends_on: d.endsOn, venue: d.venue, city: d.city,
    state: d.state, entries_close_at: d.entriesCloseAt, payment_link: d.paymentLink, contact: d.contact, about: d.about, flyer_path: flyerPath, status: "draft",
  }).select("id,slug").single();
  if (error || !data) return err(error, "createDraftFromFlyer", [[/HG_RATE_LIMIT/, "You've added 20 events today. Try again tomorrow."]]);
  const ev = data as { id: string; slug: string };
  if (d.classes.length) {
    const { error: ce } = await sb.from("classes").insert(d.classes.map((c, n) => ({ event_id: ev.id, name: c.name, entry_fee_cents: c.feeCents, added_money_cents: c.addedCents, sort: (n + 1) * 10 })));
    if (ce) console.error("[events] flyer classes:", ce.message);
  }
  if (d.extras.length) {
    const { error: xe } = await sb.from("event_extras").insert(d.extras.map((x, n) => ({ event_id: ev.id, kind: x.kind, label: x.label, price_cents: x.priceCents, per_night: true, sort: (n + 1) * 10 })));
    if (xe) console.error("[events] flyer extras:", xe.message);
  }
  return { ok: true, id: ev };
}

export type DraftDetail = { event: EventFull; classes: { id: string; name: string; entry_fee_cents: number; added_money_cents: number }[]; flyerUrl: string | null };
export async function getDraft(id: string): Promise<DraftDetail | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data } = await sb.from("events").select(EVENT_COLS).eq("id", id).eq("owner_id", userId).maybeSingle();
  if (!data) return null;
  const cl = await sb.from("classes").select("id,name,entry_fee_cents,added_money_cents").eq("event_id", id).order("sort").limit(100);
  const event = data as EventFull;
  return {
    event, flyerUrl: await eventFileUrl(event.flyer_path),
    classes: ((cl.data ?? []) as DraftDetail["classes"]).map((c) => ({ ...c, entry_fee_cents: Number(c.entry_fee_cents), added_money_cents: Number(c.added_money_cents) })),
  };
}

export type DraftPatch = {
  name: string; kind: string; starts_on: string; ends_on: string | null; venue: string | null; city: string | null; state: string | null;
  entries_close_at: string | null; payment_link: string | null; contact: string | null; about: string | null;
};
export async function saveDraft(id: string, patch: DraftPatch, classes: { id: string | null; name: string; feeCents: number; addedCents: number; remove: boolean }[]): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("events").update(patch).eq("id", id).eq("owner_id", userId).select("id");
  if (error) return err(error, "saveDraft", [[/events_dates/, "The last day must be on or after the first day."]]);
  if (!data?.length) return { ok: false, error: "That draft wasn't found." };
  for (const [n, c] of classes.entries()) {
    const r = c.id
      ? c.remove ? await sb.from("classes").delete().eq("id", c.id).eq("event_id", id)
        : await sb.from("classes").update({ name: c.name, entry_fee_cents: c.feeCents, added_money_cents: c.addedCents }).eq("id", c.id).eq("event_id", id)
      : c.remove || !c.name ? { error: null }
        : await sb.from("classes").insert({ event_id: id, name: c.name, entry_fee_cents: c.feeCents, added_money_cents: c.addedCents, sort: (n + 1) * 10 });
    if (r.error) return err(r.error, "saveDraft classes");
  }
  return { ok: true, id };
}
export async function deleteDraft(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { error } = await sb.from("events").delete().eq("id", id).eq("owner_id", userId).eq("status", "draft");
  return error ? err(error, "deleteDraft") : { ok: true, id };
}
