import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { loadRows, isMissing, type Loaded } from "@core/data/safe";

// Organizer side of events (HorseGPT APP, schema horsegpt): the event, its classes, extras, schedule,
// sponsors, staff, volunteers, sanctions, entries, stalls, draw, scoring, office money and reports.
// Every call acts as the signed-in member; row security and the event functions decide who may do what
// (owner = events.owner_id; staff = event_staff; publishing needs an approved producer application).

export type Res<T> = { ok: true; data: T } | { ok: false; error: string };
type PgError = { code?: string; message?: string; details?: string } | null;

const ok = <T>(data: T): Res<T> => ({ ok: true, data });

/** Turns database refusals into plain words. */
export function why(e: PgError, what = "That"): string {
  const m = `${e?.message ?? ""} ${e?.details ?? ""}`;
  if (isMissing(e)) return `${what} isn't switched on yet. Nothing was lost.`;
  if (/HG_NOT_PRODUCER/.test(m)) return "Your producer application has to be approved before you can publish events.";
  if (/HG_RATE_LIMIT/.test(m)) return "That's the limit for today. Try again tomorrow.";
  if (/HG_NOT_ALLOWED|42501|row-level security|permission denied/i.test(m) || e?.code === "42501") return "Only this event's owner or office staff can do that.";
  if (/HG_SCORER_WINS/.test(m)) return "The official scorer already saved this run. Ask them to change it.";
  if (/HG_BAD_CLASS/.test(m)) return "That class isn't part of this event.";
  if (/HG_MAX_HORSES/.test(m)) return m.replace(/.*HG_MAX_HORSES:\s*/, "Limit reached: ").trim();
  if (/events_dates/.test(m)) return "The last day can't be before the first day.";
  if (/events_entry_window/.test(m)) return "Entries can't close before they open.";
  if (/payment_link|website/.test(m) && /check/.test(m)) return "Links must start with https://";
  if (/state/.test(m) && /check/.test(m)) return "Use the two-letter state, like TX.";
  if (/duplicate key|23505/.test(m) || e?.code === "23505") return "That's already there.";
  if (e?.code === "23514" || /violates check/.test(m)) return "One of the values isn't allowed. Check the numbers and lengths.";
  return `${what} didn't save. Check your signal and try again.`;
}

const fail = <T>(e: PgError, what?: string): Res<T> => ({ ok: false, error: why(e, what) });

// ---------- Producer approval ----------

export type ProducerApp = { id: string; org_name: string; status: "pending" | "approved" | "rejected"; created_at: string; review_note: string | null };

export async function myProducerApp(): Promise<{ app: ProducerApp | null; isProducer: boolean; state: Loaded<ProducerApp>["state"] }> {
  const sb = await supabaseServer();
  const [r, p] = await Promise.all([
    loadRows<ProducerApp>(sb.from("producer_applications").select("id,org_name,status,created_at,review_note").order("created_at", { ascending: false }).limit(5)),
    sb.rpc("is_producer"),
  ]);
  const app = r.rows.find((a) => a.status === "approved") ?? r.rows[0] ?? null;
  return { app, isProducer: Boolean(p.data), state: r.state };
}

export async function applyProducer(org: string, about: string | null, website: string | null): Promise<Res<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.from("producer_applications").insert({ org_name: org, about, website });
  if (error?.code === "23505") return { ok: false, error: "Your application is already being checked." };
  return error ? fail(error, "Your application") : ok(null);
}

// ---------- Events ----------

export type OrgEvent = {
  id: string; owner_id: string; name: string; slug: string; kind: string; disciplines: string[]; starts_on: string; ends_on: string | null;
  venue: string | null; city: string | null; state: string | null; lat: number | null; lng: number | null; timezone: string | null;
  entries_open_at: string | null; entries_close_at: string | null; status: string; about: string | null; flyer_path: string | null;
  venue_map_path: string | null; payment_link: string | null; contact: string | null; added_money_cents: number;
  arena_status: string | null; arena_note: string | null; arena_status_at: string | null; show_public: boolean; terms_cover_publishing: boolean;
};
const EVENT_COLS = "id,owner_id,name,slug,kind,disciplines,starts_on,ends_on,venue,city,state,lat,lng,timezone,entries_open_at,entries_close_at,status,about,flyer_path,venue_map_path,payment_link,contact,added_money_cents,arena_status,arena_note,arena_status_at,show_public,terms_cover_publishing";

export type MyEvent = OrgEvent & { role: "owner" | string };

/** Events I own or staff, newest first. */
export async function myOrgEvents(): Promise<Loaded<MyEvent>> {
  const me = await getMe();
  if (!me) return { rows: [], state: "error" };
  const sb = await supabaseServer();
  const staff = await loadRows<{ event_id: string; role: string }>(sb.from("event_staff").select("event_id,role").eq("user_id", me.userId));
  const ids = [...new Set(staff.rows.map((s) => s.event_id))];
  const q = sb.from("events").select(EVENT_COLS).order("starts_on", { ascending: false }).limit(200);
  const r = await loadRows<OrgEvent>(ids.length ? q.or(`owner_id.eq.${me.userId},id.in.(${ids.join(",")})`) : q.eq("owner_id", me.userId));
  return {
    state: r.state,
    rows: r.rows.map((e) => ({ ...e, role: e.owner_id === me.userId ? "owner" : staff.rows.find((s) => s.event_id === e.id)?.role ?? "staff" })),
  };
}

export type EventAccess = { event: OrgEvent; isOwner: boolean; canRun: boolean; canStaff: boolean; roles: string[]; userId: string };

/** The event plus what I may do there; null when it isn't mine to run. */
export async function eventForOffice(id: string): Promise<EventAccess | null | "error"> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const me = await getMe();
  if (!me) return null;
  const sb = await supabaseServer();
  const [ev, run, staff, roles] = await Promise.all([
    sb.from("events").select(EVENT_COLS).eq("id", id).maybeSingle(),
    sb.rpc("can_run_event", { p_event: id }),
    sb.rpc("can_staff_event", { p_event: id }),
    sb.from("event_staff").select("role").eq("event_id", id).eq("user_id", me.userId),
  ]);
  if (ev.error) return "error";
  if (!ev.data || !staff.data) return null;
  const event = ev.data as OrgEvent;
  return {
    event, isOwner: event.owner_id === me.userId, canRun: Boolean(run.data), canStaff: Boolean(staff.data),
    roles: ((roles.data ?? []) as { role: string }[]).map((r) => r.role), userId: me.userId,
  };
}

export type EventInput = Partial<Omit<OrgEvent, "id" | "owner_id" | "arena_status" | "arena_note" | "arena_status_at">>;

export async function createEvent(input: EventInput & { name: string; slug: string; starts_on: string }): Promise<Res<string>> {
  const sb = await supabaseServer();
  for (let i = 0; i < 3; i++) {
    const slug = i === 0 ? input.slug : `${input.slug.slice(0, 80)}-${Math.random().toString(36).slice(2, 6)}`;
    const { data, error } = await sb.from("events").insert({ ...input, slug, status: "draft" }).select("id").single();
    if (!error) return ok((data as { id: string }).id);
    if (!(error.code === "23505" && /slug/.test(error.message ?? ""))) return fail(error, "The event");
  }
  return { ok: false, error: "Pick a slightly different name and try again." };
}

export async function updateEvent(id: string, patch: EventInput): Promise<Res<null>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("events").update(patch).eq("id", id).select("id");
  if (error) return fail(error, "The event");
  return data?.length ? ok(null) : { ok: false, error: "Only the event's owner can change its details." };
}

export async function deleteDraftEvent(id: string): Promise<Res<null>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("events").delete().eq("id", id).eq("status", "draft").select("id");
  if (error) return fail(error, "The event");
  return data?.length ? ok(null) : { ok: false, error: "Only a draft event can be deleted by its owner." };
}

// ---------- Event parts ----------

export type Klass = {
  id: string; event_id: string; name: string; discipline: string | null; kind: string; division_count: number; d_split: number;
  entry_fee_cents: number; office_fee_cents: number; added_money_cents: number; payback_pct: number | null; places_paid: number | null;
  sort: number; starts_at: string | null; status: string; show_on_horsegpt: boolean; max_horses_per_rider: number | null;
};
export type Division = { id: string; class_id: string; division: string; sort: number; cutoff_seconds: number | null; entries_count: number | null; purse_cents: number | null; payout_pcts: number[] };
export type Extra = { id: string; kind: string; label: string; price_cents: number; per_night: boolean; qty_available: number | null; sort: number };
export type ScheduleItem = { id: string; class_id: string | null; starts_at: string; label: string; arena: string | null };
export type Sponsor = { id: string; name: string; website: string | null; level: string | null; thanks_text: string | null };
export type Staff = { user_id: string; role: string; name: string; member_no: number | null };
export type Shift = { id: string; role: string; starts_at: string; ends_at: string; volunteer_id: string | null; status: string; hours_logged: number | null; note: string | null; volunteer_name: string | null };
export type Sanction = { id: string; association: string; status: string; document_path: string | null; submitted_on: string | null; decided_on: string | null; note: string | null };
export type LedgerLine = { id: string; kind: string; amount_cents: number; payer_name: string | null; note: string | null; recorded_at: string; entry_id: string | null };
export type EventUpdate = { id: string; kind: string; message: string | null; created_at: string; class_id: string | null };
export type Entry = {
  id: string; class_id: string; entrant_id: string; rider_name: string | null; horse_name: string | null; status: string; fee_cents: number;
  back_number: string | null; draw_position: number | null; ride_at: string | null; drag_before: boolean; checked_in_at: string | null;
  division_pick: string | null; start_pref: string; notes: string | null; created_at: string;
};
export type StallBooking = { id: string; kind: string; arrive_on: string; depart_on: string; qty: number; status: string; stall_label: string | null; note: string | null; owner_id: string; event_extra_id: string | null };
export type ResultRow = {
  id: string; entry_id: string | null; class_id: string; division: string | null; place: number | null; tie_count: number; time_seconds: number | null;
  time_text: string | null; score: number | null; no_time_code: string | null; money_cents: number; back_number: string | null; run_order: number | null;
  rider_name: string | null; horse_name: string | null; status: string; client_uuid: string | null; recorded_by_scorer: boolean;
};
export type Purse = { entries: number; gross_cents: number; office_cents: number; added_cents: number; purse_cents: number; nbha_rule_ok: boolean | null };
export type ReportRow = { class_id: string; class_name: string; entries: number; scratched: number; riders: number; fees_cents: number; purse_cents: number; paid_out_cents: number };

const CLASS_COLS = "id,event_id,name,discipline,kind,division_count,d_split,entry_fee_cents,office_fee_cents,added_money_cents,payback_pct,places_paid,sort,starts_at,status,show_on_horsegpt,max_horses_per_rider";
const ENTRY_COLS = "id,class_id,entrant_id,rider_name,horse_name,status,fee_cents,back_number,draw_position,ride_at,drag_before,checked_in_at,division_pick,start_pref,notes,created_at";
const RESULT_COLS = "id,entry_id,class_id,division,place,tie_count,time_seconds,time_text,score,no_time_code,money_cents,back_number,run_order,rider_name,horse_name,status,client_uuid,recorded_by_scorer";

export async function eventClasses(eventId: string) {
  const sb = await supabaseServer();
  return loadRows<Klass>(sb.from("classes").select(CLASS_COLS).eq("event_id", eventId).order("sort").order("name"));
}
export async function classById(classId: string) {
  if (!/^[0-9a-f-]{36}$/i.test(classId)) return null;
  const sb = await supabaseServer();
  const { data } = await sb.from("classes").select(CLASS_COLS).eq("id", classId).maybeSingle();
  return (data as Klass | null) ?? null;
}
export async function classDivisions(classIds: string[]) {
  if (!classIds.length) return { rows: [] as Division[], state: "ok" as const };
  const sb = await supabaseServer();
  return loadRows<Division>(sb.from("class_divisions").select("id,class_id,division,sort,cutoff_seconds,entries_count,purse_cents,payout_pcts").in("class_id", classIds).order("sort"));
}
export async function eventExtras(eventId: string) {
  const sb = await supabaseServer();
  return loadRows<Extra>(sb.from("event_extras").select("id,kind,label,price_cents,per_night,qty_available,sort").eq("event_id", eventId).order("sort").order("label"));
}
export async function eventSchedule(eventId: string) {
  const sb = await supabaseServer();
  return loadRows<ScheduleItem>(sb.from("event_schedule").select("id,class_id,starts_at,label,arena").eq("event_id", eventId).order("starts_at"));
}
export async function eventSponsors(eventId: string) {
  const sb = await supabaseServer();
  return loadRows<Sponsor>(sb.from("event_sponsors").select("id,name,website,level,thanks_text").eq("event_id", eventId).order("sort").order("name"));
}
type Card = { user_id: string; member_no: number; display_name: string };
async function names(ids: string[]): Promise<Map<string, Card>> {
  const sb = await supabaseServer();
  const out = new Map<string, Card>();
  await Promise.all([...new Set(ids)].map(async (id) => {
    const { data } = await sb.rpc("member_card", { p_user: id });
    const c = ((data ?? []) as Card[])[0];
    if (c) out.set(id, c);
  }));
  return out;
}
export async function eventStaff(eventId: string): Promise<Loaded<Staff>> {
  const sb = await supabaseServer();
  const r = await loadRows<{ user_id: string; role: string }>(sb.from("event_staff").select("user_id,role").eq("event_id", eventId).order("created_at"));
  const n = await names(r.rows.map((s) => s.user_id));
  return { state: r.state, rows: r.rows.map((s) => ({ ...s, name: n.get(s.user_id)?.display_name ?? "A member", member_no: n.get(s.user_id)?.member_no ?? null })) };
}
export async function eventShifts(eventId: string): Promise<Loaded<Shift>> {
  const sb = await supabaseServer();
  const r = await loadRows<Omit<Shift, "volunteer_name">>(sb.from("volunteer_shifts").select("id,role,starts_at,ends_at,volunteer_id,status,hours_logged,note").eq("event_id", eventId).order("starts_at"));
  const n = await names(r.rows.map((s) => s.volunteer_id).filter((x): x is string => Boolean(x)));
  return { state: r.state, rows: r.rows.map((s) => ({ ...s, volunteer_name: s.volunteer_id ? n.get(s.volunteer_id)?.display_name ?? "A member" : null })) };
}
export async function eventSanctions(eventId: string) {
  const sb = await supabaseServer();
  return loadRows<Sanction>(sb.from("event_sanctions").select("id,association,status,document_path,submitted_on,decided_on,note").eq("event_id", eventId).order("created_at"));
}
export async function eventLedger(eventId: string) {
  const sb = await supabaseServer();
  return loadRows<LedgerLine>(sb.from("office_ledger").select("id,kind,amount_cents,payer_name,note,recorded_at,entry_id").eq("event_id", eventId).order("recorded_at", { ascending: false }).limit(500));
}
export async function eventUpdates(eventId: string, limit = 10) {
  const sb = await supabaseServer();
  return loadRows<EventUpdate>(sb.from("event_updates").select("id,kind,message,created_at,class_id").eq("event_id", eventId).order("created_at", { ascending: false }).limit(limit));
}
export async function eventEntries(eventId: string, classId?: string) {
  const sb = await supabaseServer();
  let q = sb.from("entries").select(ENTRY_COLS).eq("event_id", eventId);
  if (classId) q = q.eq("class_id", classId);
  return loadRows<Entry>(q.order("draw_position", { ascending: true, nullsFirst: false }).order("created_at").limit(2000));
}
export async function eventStalls(eventId: string) {
  const sb = await supabaseServer();
  return loadRows<StallBooking>(sb.from("stall_bookings").select("id,kind,arrive_on,depart_on,qty,status,stall_label,note,owner_id,event_extra_id").eq("event_id", eventId).order("created_at"));
}
export async function classResults(classId: string) {
  const sb = await supabaseServer();
  return loadRows<ResultRow>(sb.from("results").select(RESULT_COLS).eq("class_id", classId).in("status", ["unofficial", "official", "corrected"]).order("division", { nullsFirst: false }).order("place", { nullsFirst: false }).order("run_order"));
}
export async function classPurse(classId: string): Promise<Purse | null> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("class_purse", { p_class: classId });
  return ((data ?? []) as Purse[])[0] ?? null;
}
export async function eventReport(eventId: string) {
  const sb = await supabaseServer();
  return loadRows<ReportRow>(sb.rpc("producer_event_report", { p_event: eventId }));
}
export type SeasonRow = { event_id: string; event_name: string; starts_on: string; entries: number; riders: number; fees_cents: number; paid_out_cents: number };
export async function seasonReport(year: number) {
  const sb = await supabaseServer();
  return loadRows<SeasonRow>(sb.rpc("producer_season_report", { p_year: year }));
}
export type DrawRow = { draw_position: number; ride_at: string | null; drag_before: boolean; back_number: string | null; rider_name: string; horse_name: string; entry_status: string };
export async function drawList(classId: string) {
  const sb = await supabaseServer();
  return loadRows<DrawRow>(sb.rpc("event_draw_list", { p_class: classId }));
}

// ---------- Writes on event parts (row security checks the runner) ----------

type Table = "classes" | "class_divisions" | "event_extras" | "event_schedule" | "event_sponsors" | "volunteer_shifts" | "event_sanctions" | "entries" | "stall_bookings";

export async function insertRow(table: Table, row: Record<string, unknown>, what: string): Promise<Res<string>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from(table).insert(row).select("id").single();
  return error ? fail(error, what) : ok((data as { id: string }).id);
}
export async function updateRow(table: Table, id: string, patch: Record<string, unknown>, what: string, eventId?: string): Promise<Res<null>> {
  const sb = await supabaseServer();
  let q = sb.from(table).update(patch).eq("id", id);
  if (eventId && table !== "class_divisions") q = q.eq("event_id", eventId);
  const { data, error } = await q.select("id");
  if (error) return fail(error, what);
  return data?.length ? ok(null) : { ok: false, error: "Only this event's office can change that." };
}
export async function deleteRow(table: Table, id: string, eventId: string, what: string): Promise<Res<null>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from(table).delete().eq("id", id).eq("event_id", eventId).select("id");
  if (error) return fail(error, what);
  return data?.length ? ok(null) : { ok: false, error: "Only this event's office can remove that." };
}

export async function addStaff(eventId: string, handle: string, role: string): Promise<Res<string>> {
  const sb = await supabaseServer();
  const { data: uid } = await sb.rpc("member_by_handle", { p_handle: handle });
  if (!uid) return { ok: false, error: "We couldn't find that person. Search for them by name again." };
  const { error } = await sb.from("event_staff").insert({ event_id: eventId, user_id: uid as string, role });
  return error ? fail(error, "The staff member") : ok(uid as string);
}
export async function removeStaff(eventId: string, userId: string, role: string): Promise<Res<null>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.from("event_staff").delete().eq("event_id", eventId).eq("user_id", userId).eq("role", role).select("user_id");
  if (error) return fail(error, "The staff member");
  return data?.length ? ok(null) : { ok: false, error: "Only the event's owner can remove staff." };
}

export async function addLedger(row: { event_id: string; kind: string; amount_cents: number; payer_name: string | null; note: string | null; client_uuid: string; entry_id?: string | null }): Promise<Res<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.from("office_ledger").insert({ ...row, device_id: "web" });
  if (error?.code === "23505") return ok(null); // the same line sent twice (offline resend): already saved
  return error ? fail(error, "The money line") : ok(null);
}

export async function postArenaStatus(eventId: string, status: string, note: string | null, classId: string | null): Promise<Res<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("event_set_arena_status", { p_event: eventId, p_status: status, p_note: note, p_class: classId });
  return error ? fail(error, "The arena status") : ok(null);
}
export async function postUpdate(eventId: string, kind: "up_next" | "message" | "results_posted", message: string, classId: string | null): Promise<Res<null>> {
  const sb = await supabaseServer();
  const { error } = await sb.from("event_updates").insert({ event_id: eventId, kind, message, class_id: classId });
  return error ? fail(error, "The update") : ok(null);
}

export async function drawClass(classId: string, opts: { gap: number; secondsPerRun: number | null; dragEvery: number | null; dragMinutes: number }): Promise<Res<number>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("producer_draw_class", {
    p_class: classId, p_min_gap: opts.gap, p_seconds_per_run: opts.secondsPerRun, p_drag_every: opts.dragEvery, p_drag_minutes: opts.dragMinutes,
  });
  return error ? fail(error, "The draw") : ok(Number(data ?? 0));
}

export async function saveRun(entryId: string, run: { time: number | null; timeText: string | null; code: string | null; score: number | null; clientUuid: string }): Promise<Res<string>> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("office_save_run", {
    p_entry: entryId, p_time_seconds: run.time, p_time_text: run.timeText, p_no_time_code: run.code, p_score: run.score,
    p_points: null, p_client_uuid: run.clientUuid, p_device: "web-scorer",
  });
  return error ? fail(error, "The run") : ok(String(data));
}

/** Sets each division's purse and place percentages, then works out divisions, places and money. */
export async function finalizeClass(k: Klass, divisionPcts: number[], placePcts: number[], official: boolean): Promise<Res<number>> {
  const sb = await supabaseServer();
  const purse = await classPurse(k.id);
  if (!purse) return { ok: false, error: "The purse couldn't be worked out. Try again." };
  const shares = divisionPcts.map((p) => Math.floor((purse.purse_cents * p) / 100));
  shares[0] = (shares[0] ?? 0) + (purse.purse_cents - shares.reduce((a, b) => a + b, 0));
  const rows = divisionPcts.map((_, i) => ({ class_id: k.id, division: `${i + 1}D`, sort: i + 1, purse_cents: shares[i], payout_pcts: placePcts }));
  const up = await sb.from("class_divisions").upsert(rows, { onConflict: "class_id,division" });
  if (up.error) return fail(up.error, "The payout plan");
  const { data, error } = await sb.rpc("class_finalize", { p_class: k.id, p_official: official });
  return error ? fail(error, "Placings") : ok(Number(data ?? 0));
}

export async function payoutCalc(entries: number, fee: number, office: number, added: number, payback: number) {
  const sb = await supabaseServer();
  const [calc, rule] = await Promise.all([
    sb.rpc("payout_calc", { p_entries: entries, p_fee_cents: fee, p_office_fee_cents: office, p_added_cents: added, p_payback_pct: payback }),
    fee > 0 ? sb.rpc("payout_rule_ok_nbha", { p_jackpot_pct: (100 * (fee - Math.min(office, fee))) / fee, p_office_pct: (100 * Math.min(office, fee)) / fee, p_added_cents: added }) : Promise.resolve({ data: null, error: null }),
  ]);
  if (calc.error) return { ok: false as const, error: why(calc.error, "The calculator") };
  const row = ((calc.data ?? []) as { gross_cents: number; office_cents: number; purse_cents: number }[])[0];
  return { ok: true as const, data: { ...row, nbha: rule.data as boolean | null } };
}

export async function divisionCutoffs(fastest: number, divisions: number, split: number) {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("d_cutoffs", { p_fastest: fastest, p_divisions: divisions, p_split: split });
  return (data ?? []) as { division: string; starts_at_seconds: number }[];
}

/** Uploads an image (flyer, venue map) to the member's own folder in the private "photos" bucket. */
export async function storeEventImage(userId: string, eventId: string, kind: "flyer" | "map", file: File): Promise<Res<string>> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return { ok: false, error: "Use a JPG, PNG or WebP picture." };
  if (file.size > 5 * 1024 * 1024) return { ok: false, error: "Pictures can be up to 5 MB." };
  const sb = await supabaseServer();
  const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${userId}/events/${eventId}/${kind}-${Date.now()}.${ext}`;
  const { error } = await sb.storage.from("photos").upload(path, new Uint8Array(await file.arrayBuffer()), { contentType: file.type, upsert: false });
  return error ? { ok: false, error: "The picture didn't upload. Try again." } : ok(path);
}

export async function signedImage(path: string | null): Promise<string | null> {
  if (!path) return null;
  const sb = await supabaseServer();
  const { data } = await sb.storage.from("photos").createSignedUrl(path, 3600);
  return data?.signedUrl ?? null;
}

/** Gate Coggins check: latest Coggins per live entry of this event (horsegpt.gate_coggins, event staff only). */
export type GateCogginsRow = { entry_id: string; tested_on: string; expires_on: string; result: string | null };
export async function gateCogginsFor(eventId: string): Promise<{ byEntry: Map<string, GateCogginsRow>; failed: boolean }> {
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("gate_coggins", { p_event: eventId });
  if (error) console.error("[producer] gate_coggins:", error.message);
  return { byEntry: new Map(((data ?? []) as GateCogginsRow[]).map((r) => [r.entry_id, r])), failed: Boolean(error) };
}
