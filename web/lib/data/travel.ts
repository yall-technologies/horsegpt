import "server-only";
import { zonedToUtc } from "@/lib/care-dates";
import { type StopType } from "@/lib/travel/stop-types";
import { readChecklist, type CheckItem } from "@/lib/travel/trip";
import { db, loaded, savedError, type Loaded, type Saved } from "@core/data/db";

// Travel and hauling: trips (horsegpt.trips), trailers (horsegpt.equipment kind 'trailer'), Coggins and
// health certificates (horsegpt.care_records kinds 'coggins' / 'health_certificate'), the hauling load board
// (horsegpt.haul_posts), travel stops (horsegpt.travel_stops) and the member's emergency contacts
// (horsegpt.emergency_contacts_list()). Row security decides who sees what; these only read and write.

// ---- trips ---------------------------------------------------------------------------------------
export type Trip = {
  id: string; title: string; leaveOn: string; returnOn: string | null; fromState: string | null; toStates: string[];
  destination: string | null; animalIds: string[]; trailerId: string | null; checklist: CheckItem[]; notes: string | null;
  updatedAt?: string;
};
type TripRow = {
  id: string; title: string; leave_on: string; return_on: string | null; from_state: string | null; to_states: string[] | null;
  destination: string | null; animal_ids: string[] | null; trailer_id: string | null; checklist: unknown; notes: string | null; updated_at?: string;
};
const TRIP_COLS = "id,title,leave_on,return_on,from_state,to_states,destination,animal_ids,trailer_id,checklist,notes,updated_at";
const toTrip = (r: TripRow): Trip => ({
  id: r.id, title: r.title, leaveOn: r.leave_on, returnOn: r.return_on, fromState: r.from_state, toStates: r.to_states ?? [],
  destination: r.destination, animalIds: r.animal_ids ?? [], trailerId: r.trailer_id, checklist: readChecklist(r.checklist), notes: r.notes, updatedAt: r.updated_at,
});
const isId = (s: string) => /^[0-9a-f-]{36}$/i.test(s);

export async function listTrips(): Promise<Loaded<Trip>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("trips").select(TRIP_COLS).order("leave_on", { ascending: true }).limit(200);
  const out = loaded((data ?? []) as TripRow[], error, "listTrips");
  return { rows: out.rows.map(toTrip), failed: out.failed };
}

export async function getTrip(id: string): Promise<Trip | null> {
  if (!isId(id)) return null;
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data, error } = await sb.from("trips").select(TRIP_COLS).eq("id", id).maybeSingle();
  if (error || !data) return null;
  return toTrip(data as TripRow);
}

export type NewTrip = Omit<Trip, "id" | "updatedAt">;
export async function createTrip(t: NewTrip): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("trips").insert({
    created_by: userId, title: t.title, leave_on: t.leaveOn, return_on: t.returnOn, from_state: t.fromState, to_states: t.toStates,
    destination: t.destination, animal_ids: t.animalIds, trailer_id: t.trailerId, checklist: t.checklist, notes: t.notes,
  }).select("id").single();
  if (error || !data) return savedError(error, "createTrip");
  return { ok: true, id: (data as { id: string }).id };
}

/**
 * Changes the checklist safely when several taps arrive at once: reads it, applies the change, and saves only
 * if nobody saved in between (updated_at unchanged); otherwise reads again and retries.
 */
export async function editChecklist(id: string, change: (items: CheckItem[]) => CheckItem[] | string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId || !isId(id)) return { ok: false, error: "Sign in again to save." };
  for (let tries = 0; tries < 6; tries++) {
    const { data: row, error: readErr } = await sb.from("trips").select("checklist,updated_at").eq("id", id).maybeSingle();
    if (readErr) return savedError(readErr, "editChecklist read");
    if (!row) return { ok: false, error: "That trip isn't on your list any more." };
    const next = change(readChecklist((row as { checklist: unknown }).checklist));
    if (typeof next === "string") return { ok: false, error: next };
    const { data, error } = await sb.from("trips").update({ checklist: next }).eq("id", id)
      .eq("updated_at", (row as { updated_at: string }).updated_at).select("id");
    if (error) return savedError(error, "editChecklist");
    if (data?.length) return { ok: true, id };
  }
  return { ok: false, error: "That didn't save because the list changed at the same time. Reload the page and try again." };
}

export async function deleteTrip(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId || !isId(id)) return { ok: false, error: "Sign in again." };
  const { error } = await sb.from("trips").delete().eq("id", id);
  if (error) return savedError(error, "deleteTrip");
  return { ok: true, id };
}

// ---- trailers (equipment) ------------------------------------------------------------------------
export type Trailer = { id: string; name: string };
export async function listTrailers(): Promise<Loaded<Trailer>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.from("equipment").select("id,name").eq("kind", "trailer").order("name").limit(100);
  return loaded((data ?? []) as Trailer[], error, "listTrailers");
}

export async function addTrailer(name: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("equipment").insert({ created_by: userId, kind: "trailer", name }).select("id").single();
  if (error || !data) return savedError(error, "addTrailer");
  return { ok: true, id: (data as { id: string }).id };
}

// ---- Coggins and health certificates ------------------------------------------------------------
export type Paper = { animalId: string; kind: "coggins" | "health_certificate"; date: string; expiresOn: string | null };
/** The newest Coggins and health certificate for each horse. */
export async function latestPapers(animalIds: string[]): Promise<{ byHorse: Map<string, { coggins?: Paper; cvi?: Paper }>; failed: boolean }> {
  const byHorse = new Map<string, { coggins?: Paper; cvi?: Paper }>();
  if (!animalIds.length) return { byHorse, failed: false };
  const { sb } = await db();
  const { data, error } = await sb.from("care_records").select("animal_id,kind,occurred_on,expires_on")
    .in("animal_id", animalIds).in("kind", ["coggins", "health_certificate"]).order("occurred_on", { ascending: false }).limit(500);
  const out = loaded((data ?? []) as { animal_id: string; kind: Paper["kind"]; occurred_on: string; expires_on: string | null }[], error, "latestPapers");
  for (const r of out.rows) {
    const cur = byHorse.get(r.animal_id) ?? {};
    const p: Paper = { animalId: r.animal_id, kind: r.kind, date: r.occurred_on, expiresOn: r.expires_on };
    if (r.kind === "coggins" && !cur.coggins) cur.coggins = p;
    if (r.kind === "health_certificate" && !cur.cvi) cur.cvi = p;
    byHorse.set(r.animal_id, cur);
  }
  return { byHorse, failed: out.failed };
}

// ---- trip on the calendar (horsegpt.calendar_events, linked by trip_id) --------------------------
export async function tripCalendarEvent(tripId: string): Promise<string | null> {
  const { sb } = await db();
  const { data } = await sb.from("calendar_events").select("id").eq("trip_id", tripId).neq("status", "cancelled").limit(1);
  return (data?.[0] as { id: string } | undefined)?.id ?? null;
}

export async function putTripOnCalendar(t: Trip, tz: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const existing = await tripCalendarEvent(t.id);
  if (existing) return { ok: true, id: existing };
  const starts = zonedToUtc(t.leaveOn, null, tz);
  const ends = t.returnOn && t.returnOn > t.leaveOn ? zonedToUtc(t.returnOn, null, tz) : null;
  const { data, error } = await sb.from("calendar_events").insert({
    created_by: userId, area_code: "travel", kind: "trip", title: `Leave for ${t.title}`.slice(0, 200),
    notes: t.destination ? `Going to ${t.destination}` : null, starts_at: starts, ends_at: ends, all_day: true, tz,
    trip_id: t.id, equipment_id: t.trailerId, animal_id: t.animalIds.length === 1 ? t.animalIds[0] : null,
    source_table: "trips", source_id: t.id,
  }).select("id").single();
  if (error || !data) return savedError(error, "putTripOnCalendar");
  return { ok: true, id: (data as { id: string }).id };
}

// ---- hauling load board --------------------------------------------------------------------------
export type HaulPost = {
  id: string; mine: boolean; authorId: string; authorName: string; kind: "have_room" | "need_ride";
  fromCity: string | null; fromState: string; toCity: string | null; toState: string; leaveOn: string;
  spaces: number | null; notes: string | null; status: "open" | "closed"; createdAt: string;
};
type HaulRow = {
  id: string; created_by: string; kind: HaulPost["kind"]; from_city: string | null; from_state: string; to_city: string | null;
  to_state: string; leave_on: string; spaces: number | null; notes: string | null; status: HaulPost["status"]; created_at: string;
};

async function names(ids: string[]): Promise<Map<string, string>> {
  const { sb } = await db();
  const out = new Map<string, string>();
  await Promise.all([...new Set(ids)].slice(0, 60).map(async (id) => {
    const { data } = await sb.rpc("display_name", { p_user: id });
    out.set(id, typeof data === "string" && data.trim() ? data : "A member");
  }));
  return out;
}

export async function listHaulPosts(f: { from?: string; to?: string; onOrAfter: string; kind?: HaulPost["kind"]; mine?: boolean }): Promise<Loaded<HaulPost>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  let q = sb.from("haul_posts").select("id,created_by,kind,from_city,from_state,to_city,to_state,leave_on,spaces,notes,status,created_at");
  if (f.mine) q = q.eq("created_by", userId);
  else q = q.eq("status", "open").gte("leave_on", f.onOrAfter);
  if (f.from) q = q.eq("from_state", f.from);
  if (f.to) q = q.eq("to_state", f.to);
  if (f.kind) q = q.eq("kind", f.kind);
  const { data, error } = await q.order("leave_on", { ascending: true }).order("created_at", { ascending: false }).limit(60);
  const out = loaded((data ?? []) as HaulRow[], error, "listHaulPosts");
  const who = await names(out.rows.map((r) => r.created_by));
  return {
    failed: out.failed,
    rows: out.rows.map((r) => ({
      id: r.id, mine: r.created_by === userId, authorId: r.created_by, authorName: who.get(r.created_by) ?? "A member", kind: r.kind,
      fromCity: r.from_city, fromState: r.from_state, toCity: r.to_city, toState: r.to_state, leaveOn: r.leave_on, spaces: r.spaces,
      notes: r.notes, status: r.status, createdAt: r.created_at,
    })),
  };
}

export async function getHaulPost(id: string): Promise<HaulPost | null> {
  if (!isId(id)) return null;
  const { sb, userId } = await db();
  const { data } = await sb.from("haul_posts").select("id,created_by,kind,from_city,from_state,to_city,to_state,leave_on,spaces,notes,status,created_at").eq("id", id).maybeSingle();
  if (!data) return null;
  const r = data as HaulRow;
  const who = await names([r.created_by]);
  return {
    id: r.id, mine: r.created_by === userId, authorId: r.created_by, authorName: who.get(r.created_by) ?? "A member", kind: r.kind,
    fromCity: r.from_city, fromState: r.from_state, toCity: r.to_city, toState: r.to_state, leaveOn: r.leave_on, spaces: r.spaces,
    notes: r.notes, status: r.status, createdAt: r.created_at,
  };
}

export async function createHaulPost(p: Pick<HaulPost, "kind" | "fromCity" | "fromState" | "toCity" | "toState" | "leaveOn" | "spaces" | "notes">): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to post." };
  const { data, error } = await sb.from("haul_posts").insert({
    created_by: userId, kind: p.kind, from_city: p.fromCity, from_state: p.fromState, to_city: p.toCity, to_state: p.toState,
    leave_on: p.leaveOn, spaces: p.spaces, notes: p.notes,
  }).select("id").single();
  if (error && /HG_RATE_LIMIT/.test(error.message ?? "")) {
    return { ok: false, error: "You've posted 20 times today, the daily limit. You can post again tomorrow, or close an old post and edit your notes there." };
  }
  if (error || !data) return savedError(error, "createHaulPost");
  return { ok: true, id: (data as { id: string }).id };
}

export async function closeHaulPost(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId || !isId(id)) return { ok: false, error: "Sign in again." };
  const { data, error } = await sb.from("haul_posts").update({ status: "closed" }).eq("id", id).eq("created_by", userId).select("id");
  if (error) return savedError(error, "closeHaulPost");
  if (!data?.length) return { ok: false, error: "Only the person who posted it can close it." };
  return { ok: true, id };
}

/** Sends a direct message to a member (opens or reuses the conversation). Returns the conversation id. */
export async function messageMember(to: string, body: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to send." };
  if (to === userId) return { ok: false, error: "That's your own post." };
  const open = await sb.rpc("dm_open", { p_user: to });
  const why = (e: { message?: string } | null) => {
    const m = e?.message ?? "";
    if (/youth_rule/.test(m)) return "This member is under 18, so they can only get messages from people they follow.";
    if (/unavailable|HG_DM_NOT_ALLOWED/.test(m)) return "You can't message this member.";
    if (/HG_RATE_LIMIT/.test(m)) return "You've sent 100 messages today, the daily limit. You can send more tomorrow.";
    return "Not sent. Check your signal and try again.";
  };
  if (open.error || !open.data) { console.error("[travel] dm_open:", open.error?.message); return { ok: false, error: why(open.error) }; }
  const thread = String(open.data);
  const sent = await sb.rpc("dm_send", { p_thread: thread, p_body: body });
  if (sent.error) { console.error("[travel] dm_send:", sent.error.message); return { ok: false, error: why(sent.error) }; }
  return { ok: true, id: thread };
}

// ---- travel stops --------------------------------------------------------------------------------
export type TravelStop = {
  id: string; mine: boolean; name: string; city: string | null; state: string; lat: number | null; lng: number | null;
  phone: string | null; website: string | null; stalls: number | null; hasPaddocks: boolean | null; rigParking: boolean | null;
  hookups: boolean | null; peopleLodging: boolean | null; priceNote: string | null; notes: string | null;
  status: "pending" | "listed" | "hidden"; createdAt: string; stopType: StopType; mapUrl: string | null;
};
export type StopStats = { stays: number; lastOn: string | null; mine: boolean };
type StopRow = {
  id: string; created_by: string; name: string; city: string | null; state: string; lat: number | null; lng: number | null; phone: string | null;
  website: string | null; stalls: number | null; has_paddocks: boolean | null; rig_parking: boolean | null; hookups: boolean | null;
  people_lodging: boolean | null; price_note: string | null; notes: string | null; status: TravelStop["status"]; created_at: string;
  stop_type?: StopType; map_url?: string | null;
};
const OLD_COLS = "id,created_by,name,city,state,lat,lng,phone,website,stalls,has_paddocks,rig_parking,hookups,people_lodging,price_note,notes,status,created_at";
const STOP_COLS = `${OLD_COLS},stop_type,map_url`;

export async function listStops(f: { state?: string; type?: StopType; status?: TravelStop["status"][] } = {}): Promise<Loaded<TravelStop>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const run = (cols: string, withType: boolean) => {
    let q = sb.from("travel_stops").select(cols);
    if (f.state) q = q.eq("state", f.state);
    if (withType && f.type) q = q.eq("stop_type", f.type);
    if (f.status?.length) q = q.in("status", f.status);
    return q.order("state").order("name").limit(500);
  };
  let { data, error } = await run(STOP_COLS, true);
  // Before the stop-types migration is applied, fall back to the old columns (every stop counts as an overnight stay).
  if (error && error.code === "42703") ({ data, error } = await run(OLD_COLS, false));
  const out = loaded((data ?? []) as unknown as StopRow[], error, "listStops");
  return {
    failed: out.failed,
    rows: out.rows.map((r) => ({
      id: r.id, mine: r.created_by === userId, name: r.name, city: r.city, state: r.state, lat: r.lat, lng: r.lng, phone: r.phone,
      website: r.website, stalls: r.stalls, hasPaddocks: r.has_paddocks, rigParking: r.rig_parking, hookups: r.hookups,
      peopleLodging: r.people_lodging, priceNote: r.price_note, notes: r.notes, status: r.status, createdAt: r.created_at,
      stopType: r.stop_type ?? "overnight", mapUrl: r.map_url ?? null,
    })).filter((r) => !f.type || r.stopType === f.type),
  };
}

export type NewStop = Omit<TravelStop, "id" | "mine" | "status" | "createdAt">;

// "We stayed here": how many members stayed at each stop, the latest date, and whether I did.
export async function stopStats(ids: string[]): Promise<Map<string, StopStats>> {
  const out = new Map<string, StopStats>();
  if (!ids.length) return out;
  const { sb, userId } = await db();
  if (!userId) return out;
  const { data } = await sb.rpc("travel_stop_stats", { p_ids: ids.slice(0, 500) });
  for (const r of (data ?? []) as { stop_id: string; stays: number; last_on: string | null; mine: boolean }[]) out.set(r.stop_id, { stays: r.stays, lastOn: r.last_on, mine: r.mine });
  return out;
}
export async function addStay(stopId: string, on: string, note: string | null): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId || !isId(stopId)) return { ok: false, error: "Sign in again." };
  const { error } = await sb.from("travel_stop_stays").upsert({ stop_id: stopId, user_id: userId, stayed_on: on, note }, { onConflict: "stop_id,user_id,stayed_on", ignoreDuplicates: true }); // same stop + day again = already logged (members have no UPDATE grant)
  if (error) return savedError(error, "addStay");
  return { ok: true, id: stopId };
}
export async function addStop(s: NewStop): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("travel_stops").insert({
    created_by: userId, name: s.name, city: s.city, state: s.state, lat: s.lat, lng: s.lng, phone: s.phone, website: s.website,
    stalls: s.stalls, has_paddocks: s.hasPaddocks, rig_parking: s.rigParking, hookups: s.hookups, people_lodging: s.peopleLodging,
    price_note: s.priceNote, notes: s.notes,
    ...(s.stopType !== "overnight" || s.mapUrl ? { stop_type: s.stopType, map_url: s.mapUrl } : {}),
  }).select("id").single();
  if (error && /HG_LIMIT/.test(error.message ?? "")) return { ok: false, error: "You've added 20 stops today, the daily limit. You can add more tomorrow." };
  if (error || !data) return savedError(error, "addStop");
  return { ok: true, id: (data as { id: string }).id };
}

/** Admins list or hide a stop; members can remove their own pending stop. */
export async function setStopStatus(id: string, status: "listed" | "hidden"): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId || !isId(id)) return { ok: false, error: "Sign in again." };
  const { data, error } = await sb.from("travel_stops").update({ status }).eq("id", id).select("id");
  if (error) return savedError(error, "setStopStatus");
  if (!data?.length) return { ok: false, error: "Only an admin can do that." };
  return { ok: true, id };
}

export async function removeStop(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId || !isId(id)) return { ok: false, error: "Sign in again." };
  const { error } = await sb.from("travel_stops").delete().eq("id", id).eq("created_by", userId);
  if (error) return savedError(error, "removeStop");
  return { ok: true, id };
}

// ---- emergency contacts --------------------------------------------------------------------------
export type EmergencyContact = { id: string; name: string; relation: string | null; phone: string };
export async function emergencyContacts(): Promise<Loaded<EmergencyContact>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], failed: false };
  const { data, error } = await sb.rpc("emergency_contacts_list");
  return loaded((data ?? []) as EmergencyContact[], error, "emergencyContacts");
}
