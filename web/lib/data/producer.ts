import "server-only";
import { getMe, supabaseServer } from "@core/supabase/server";
import { loadRows, isMissing, type Loaded } from "@core/data/safe";
import { liveText, type TextSetting } from "@core/policy/live";
import { fail, ok, why, type Klass, type Res } from "./producer-shared";

export { why } from "./producer-shared";
export type { Res, Klass } from "./producer-shared";
export * from "./producer-writes";

// Organizer side of events (HorseGPT APP, schema horsegpt): the event, its classes, extras, schedule,
// sponsors, staff, volunteers, sanctions, entries, stalls, draw, scoring, office money and reports.
// Every call acts as the signed-in member; row security and the event functions decide who may do what
// (owner = events.owner_id; staff = event_staff; publishing needs an approved producer application).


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
  address: string | null; enter_how: string | null; entry_terms: string | null;
  cover: string | null; ground: string | null;
};
const EVENT_COLS = "id,owner_id,name,slug,kind,disciplines,starts_on,ends_on,venue,city,state,lat,lng,timezone,entries_open_at,entries_close_at,status,about,flyer_path,venue_map_path,payment_link,contact,added_money_cents,arena_status,arena_note,arena_status_at,show_public,terms_cover_publishing,address,enter_how,entry_terms,cover,ground";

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
  division_pick: string | null; start_pref: string; notes: string | null; created_at: string; rider_age: number | null; horse_reg_number: string | null; buddy_group: string | null;
};
export type StallBooking = { id: string; kind: string; arrive_on: string; depart_on: string; qty: number; status: string; stall_label: string | null; note: string | null; owner_id: string; event_extra_id: string | null };
export type ResultRow = {
  id: string; entry_id: string | null; class_id: string; division: string | null; place: number | null; tie_count: number; time_seconds: number | null;
  time_text: string | null; score: number | null; no_time_code: string | null; money_cents: number; back_number: string | null; run_order: number | null;
  rider_name: string | null; horse_name: string | null; status: string; client_uuid: string | null; recorded_by_scorer: boolean; prize_rank: number | null;
};
export type ReportRow = { class_id: string; class_name: string; entries: number; scratched: number; riders: number; fees_cents: number; purse_cents: number; paid_out_cents: number };

/** The Admin lists an office picks from when it sets up an event and its classes. */
export async function ruleChoices(): Promise<{ covers: string[]; grounds: string[]; registries: string[] }> {
  const split = async (key: TextSetting) => (await liveText(key)).split(";").map((x) => x.trim()).filter(Boolean);
  const [covers, grounds, registries] = await Promise.all([split("event_covers"), split("event_grounds"), split("event_registries")]);
  return { covers, grounds, registries };
}
const CLASS_COLS = "id,event_id,name,discipline,kind,division_count,d_split,entry_fee_cents,office_fee_cents,added_money_cents,payback_pct,places_paid,sort,starts_at,status,show_on_horsegpt,max_horses_per_rider,entry_limit,min_age,max_age,needs_membership,team_event,registered_only,registry,min_horse_age,max_horse_age,payout_by,payout_rule_id,gaps,added_split,unfilled,rides_on,rides_as,parent_share_pct,round_no,needs_rework,draw_gap,pace_seconds,drag_every,drag_minutes,score_rule,judges";
const ENTRY_COLS = "id,class_id,entrant_id,rider_name,horse_name,status,fee_cents,back_number,draw_position,ride_at,drag_before,checked_in_at,division_pick,start_pref,notes,created_at,rider_age,horse_reg_number,buddy_group";
const RESULT_COLS = "id,entry_id,class_id,division,place,tie_count,time_seconds,time_text,score,no_time_code,money_cents,back_number,run_order,rider_name,horse_name,status,client_uuid,recorded_by_scorer,prize_rank";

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
