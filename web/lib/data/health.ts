import "server-only";
import { toReading, type Reading, type VitalDetails } from "@/lib/vitals";
import { getTz } from "@core/config/tz";
import { ymdIn } from "@/lib/care-dates";
import { toSavedCheck, type FootLog, type SavedCheck } from "@/lib/laminitis";
import type { AlertView } from "@/lib/outbreak";
import { db, savedError, type Saved } from "@core/data/db";
import { loadRows, type Loaded } from "@core/data/safe";
import { calendarRangeCached } from "./calendar";

// Health tools: vitals and weight over time, medication plans and their doses, disease outbreak alerts, and the
// care report. They sit beside lib/data/care.ts (which they don't change) and use the same backend
// (20261216130000_horsegpt_barn_care.sql, schema horsegpt):
//   care_records kind 'measurement' in area 'health': details {vitals: true, temp_f, pulse, resp, weight_lb, bcs, note},
//     written by care_record_add(p_animal, 'health', 'measurement', p_occurred_on, p_details, p_title, ..., p_tz).
//   medication_plan_create(p_animal, p_drug, p_starts_at, p_doses, p_every_hours, p_dose, p_dose_unit, p_route, p_notes, p_tz,
//     p_remind_minutes, p_prescribed_by) -> {plan_id, event_id}: one repeating calendar item per plan (record_kind 'medication_dose').
//   medication_plans (animal_id, drug, dose, dose_unit, route, every_hours, dose_count, starts_at, ends_on, calendar_event_id, notes).
//   calendar_range(...) lists each dose with its status; calendar_complete(p_event, p_occurs_at, 'done'|'skip'|'reopen')
//     ticks one dose and writes the care record ('medication_dose').
//   outbreak_alerts_near(p_state, p_days) -> (id, disease, state, county, reported_on, title, source_name, source_url);
//     outbreak_alerts: admins insert and delete.
//   care_report(p_animal, p_area, p_from, p_to) -> the rows of a horse's report.

const SIGN_IN = { ok: false as const, error: "Sign in again to save." };
const isUuid = (s: string | null | undefined) => !!s && /^[0-9a-f-]{36}$/i.test(s);

// ---------------------------------------------------------------- vitals and weight
export async function listReadings(horseId: string, { toShare = false } = {}): Promise<Loaded<Reading>> {
  const { sb, userId } = await db();
  if (!userId || !isUuid(horseId)) return { rows: [], state: "ok" };
  const r = await loadRows<{ id: string; occurred_on: string; details: Record<string, unknown> | null; created_at: string }>(
    sb.from("care_records").select("id,occurred_on,details,created_at").eq("animal_id", horseId).eq("area_code", "health").eq("kind", "measurement").in("only_me", toShare ? [false] : [false, true])
      .order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).limit(500));
  const rows = r.rows.flatMap((x) => { const v = toReading(x.id, x.occurred_on, x.details, x.created_at); return v ? [v] : []; });
  return { rows, state: r.state };
}

/** Vitals for many horses in one care_records read, grouped by horse. */
export async function listReadingsForHorses(horseIds: string[]): Promise<{ byHorse: Map<string, Reading[]>; failed: boolean }> {
  const byHorse = new Map<string, Reading[]>();
  const ids = [...new Set(horseIds.filter(isUuid))].slice(0, 20);
  for (const id of ids) byHorse.set(id, []);
  const { sb, userId } = await db();
  if (!userId || !ids.length) return { byHorse, failed: false };
  const r = await loadRows<{ id: string; animal_id: string; occurred_on: string; details: Record<string, unknown> | null; created_at: string }>(
    sb.from("care_records").select("id,animal_id,occurred_on,details,created_at").in("animal_id", ids).eq("area_code", "health").eq("kind", "measurement")
      .order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).limit(2000));
  for (const x of r.rows) {
    const v = toReading(x.id, x.occurred_on, x.details, x.created_at);
    if (v) byHorse.get(x.animal_id)?.push(v);
  }
  return { byHorse, failed: r.state === "error" };
}

export async function addReading(horseId: string, date: string, d: VitalDetails): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.rpc("care_record_add", {
    p_animal: horseId, p_area: "health", p_kind: "measurement", p_occurred_on: date, p_details: d, p_title: "Vitals and weight", p_tz: await getTz(),
  });
  const id = (data as { record_id?: string } | null)?.record_id;
  if (error || !id) return savedError(error, "addReading");
  return { ok: true, id };
}

export async function deleteReading(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  if (!isUuid(id)) return { ok: false, error: "That reading is gone." };
  const { error } = await sb.from("care_records").delete().eq("id", id).eq("kind", "measurement");
  if (error) return savedError(error, "deleteReading");
  return { ok: true, id };
}

// ---------------------------------------------------------------- medication plans
export type Plan = {
  id: string; animalId: string; drug: string; dose: number | null; doseUnit: string | null; route: string | null; everyHours: number;
  doseCount: number | null; startsAt: string; endsOn: string | null; eventId: string | null; notes: string | null;
};
export type Dose = { occursAt: string; originalAt: string; status: "open" | "done" | "skipped"; no: number };
type PlanRow = {
  id: string; animal_id: string; drug: string; dose: number | string | null; dose_unit: string | null; route: string | null; every_hours: number;
  dose_count: number | null; starts_at: string; ends_on: string | null; calendar_event_id: string | null; notes: string | null;
};

export async function listPlans(horseId: string): Promise<Loaded<Plan>> {
  const { sb, userId } = await db();
  if (!userId || !isUuid(horseId)) return { rows: [], state: "ok" };
  const r = await loadRows<PlanRow>(sb.from("medication_plans")
    .select("id,animal_id,drug,dose,dose_unit,route,every_hours,dose_count,starts_at,ends_on,calendar_event_id,notes")
    .eq("animal_id", horseId).order("starts_at", { ascending: false }).limit(50));
  return { state: r.state, rows: r.rows.map((p) => ({
    id: p.id, animalId: p.animal_id, drug: p.drug, dose: p.dose == null ? null : Number(p.dose), doseUnit: p.dose_unit, route: p.route, everyHours: p.every_hours,
    doseCount: p.dose_count, startsAt: p.starts_at, endsOn: p.ends_on, eventId: p.calendar_event_id, notes: p.notes })) };
}

type RangeRow = { event_id: string; occurs_at: string; original_at: string; status: string; occurrence_no: number | null };
const doseStatus = (s: string): Dose["status"] => (s === "done" || s === "skipped" ? s : "open");

/** Every dose of each plan, in order, with whether it was given. One calendar_range per 390-day window for every horse. */
export async function listDoses(plans: Plan[]): Promise<{ doses: Map<string, Dose[]>; failed: boolean }> {
  const out = new Map<string, Dose[]>();
  const live = plans.filter((p) => p.eventId);
  if (!live.length) return { doses: out, failed: false };
  const animals = [...new Set(live.map((p) => p.animalId))];
  const starts = live.map((p) => Date.parse(p.startsAt) - 3_600_000);
  const ends = live.map((p) => (p.doseCount ? Date.parse(p.startsAt) + p.everyHours * 3_600_000 * p.doseCount : Date.parse(p.startsAt) + 86_400_000 * 30) + 3_600_000);
  const from = Math.min(...starts), to = Math.max(...ends);
  const rows: RangeRow[] = [];
  let failed = false;
  for (let a = from; a < to; a += 390 * 86_400_000) {
    const b = Math.min(a + 390 * 86_400_000, to);
    const { data, error } = await calendarRangeCached({ p_from: new Date(a).toISOString(), p_to: new Date(b).toISOString(), p_barn: null, p_animals: animals, p_areas: ["health"] });
    if (error) { failed = true; break; }
    rows.push(...((data ?? []) as RangeRow[]));
  }
  for (const p of live) {
    const mine = rows.filter((r) => r.event_id === p.eventId).sort((x, y) => x.original_at.localeCompare(y.original_at));
    out.set(p.id, mine.map((r, i) => ({ occursAt: r.occurs_at, originalAt: r.original_at, status: doseStatus(r.status), no: r.occurrence_no ?? i + 1 })));
  }
  return { doses: out, failed };
}

export type NewPlan = {
  animalId: string; drug: string; startsAt: string; doses: number; everyHours: number; dose: number | null; doseUnit: string | null;
  route: string | null; notes: string | null; remindMinutes: number | null;
};
export async function createPlan(p: NewPlan): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.rpc("medication_plan_create", {
    p_animal: p.animalId, p_drug: p.drug, p_starts_at: p.startsAt, p_doses: p.doses, p_every_hours: p.everyHours, p_dose: p.dose, p_dose_unit: p.doseUnit,
    p_route: p.route, p_notes: p.notes, p_tz: await getTz(), p_remind_minutes: p.remindMinutes,
  });
  const id = (data as { plan_id?: string } | null)?.plan_id;
  if (error || !id) return savedError(error, "createPlan");
  return { ok: true, id };
}

/** Tick one dose: given, skipped, or undo. A given dose writes the horse's medication record. */
export async function tickDose(eventId: string, originalAt: string, action: "done" | "skip" | "reopen"): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  if (!isUuid(eventId) || Number.isNaN(Date.parse(originalAt))) return { ok: false, error: "That dose is gone." };
  const { error } = await sb.rpc("calendar_complete", { p_event: eventId, p_occurs_at: originalAt, p_action: action });
  if (error) return savedError(error, "tickDose");
  return { ok: true, id: eventId };
}

export async function deletePlan(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  if (!isUuid(id)) return { ok: false, error: "That plan is gone." };
  // Row security removes nothing without an error, so only a row that came back was removed.
  const { data, error } = await sb.from("medication_plans").delete().eq("id", id).select("calendar_event_id");
  if (error) return savedError(error, "deletePlan");
  const plan = (data as { calendar_event_id: string | null }[] | null)?.[0];
  if (!plan) return { ok: false, error: "That plan wasn't removed." };
  if (plan.calendar_event_id) { // its doses leave the calendar too
    const left = await sb.from("calendar_events").delete().eq("id", plan.calendar_event_id).select("id");
    if (left.error) return savedError(left.error, "deletePlan calendar");
    if (!left.data?.length) return { ok: false, error: "The plan is removed, but its doses are still on the calendar. Delete them there." };
  }
  return { ok: true, id };
}

// ---------------------------------------------------------------- outbreak alerts
export type Alert = { id: string; disease: string; state: string; county: string | null; reportedOn: string; title: string; sourceName: string; sourceUrl: string };
type AlertRow = { id: string; disease: string; state: string; county: string | null; reported_on: string; title: string; source_name: string; source_url: string };

export async function alertsNear(state: string, days = 90): Promise<Loaded<Alert>> {
  const { sb, userId } = await db();
  if (!userId) return { rows: [], state: "ok" };
  const r = await loadRows<AlertRow>(sb.rpc("outbreak_alerts_near", { p_state: state, p_days: days }));
  return { state: r.state, rows: r.rows.map((a) => ({ id: a.id, disease: a.disease, state: a.state, county: a.county, reportedOn: a.reported_on, title: a.title, sourceName: a.source_name, sourceUrl: a.source_url })) };
}

type AlertRowFull = AlertRow & { created_at: string | null; lat: number | null; lng: number | null };
/** Alerts for several states at once (a state and the ones next to it), newest first. addedOn is the day an admin copied it in ("last checked"). */
export async function alertsForStates(states: string[], days = 90): Promise<Loaded<AlertView>> {
  const { sb, userId } = await db();
  if (!userId || states.length === 0) return { rows: [], state: "ok" };
  const since = new Date(Date.now() - Math.max(1, Math.min(days, 730)) * 86_400_000).toISOString().slice(0, 10);
  const r = await loadRows<AlertRowFull>(sb.from("outbreak_alerts").select("id,disease,state,county,reported_on,title,source_name,source_url,created_at,lat,lng")
    .in("state", states.map((x) => x.toUpperCase())).gte("reported_on", since).order("reported_on", { ascending: false }).limit(300));
  const tz = await getTz();
  return { state: r.state, rows: r.rows.map((a) => ({ id: a.id, disease: a.disease, state: a.state, county: a.county, reportedOn: a.reported_on, title: a.title,
    sourceName: a.source_name, sourceUrl: a.source_url, addedOn: a.created_at ? ymdIn(a.created_at, tz) : null, lat: a.lat, lng: a.lng })) };
}

export type NewAlert = { disease: string; state: string; county: string | null; reportedOn: string; title: string; sourceName: string; sourceUrl: string; lat?: number | null; lng?: number | null };
export async function addAlert(a: NewAlert): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.from("outbreak_alerts").insert({
    disease: a.disease, state: a.state, county: a.county, reported_on: a.reportedOn, title: a.title, source_name: a.sourceName, source_url: a.sourceUrl, lat: a.lat ?? null, lng: a.lng ?? null,
  }).select("id").single();
  if (error || !data) {
    if (error?.code === "23505") return { ok: false, error: "That link is already on the list." };
    if (error?.code === "42501") return { ok: false, error: "Only admins can add alerts." };
    return savedError(error, "addAlert");
  }
  return { ok: true, id: (data as { id: string }).id };
}

export async function deleteAlert(id: string): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  if (!isUuid(id)) return { ok: false, error: "That alert is gone." };
  const { error } = await sb.from("outbreak_alerts").delete().eq("id", id);
  if (error) return savedError(error, "deleteAlert");
  return { ok: true, id };
}

/** The member's state (two letters) from their profile, for "near you". */
export async function memberState(): Promise<string | null> {
  const { sb, userId } = await db();
  if (!userId) return null;
  const { data } = await sb.from("accounts").select("residence_state").eq("user_id", userId).maybeSingle();
  const s = (data as { residence_state: string | null } | null)?.residence_state;
  return s && /^[A-Za-z]{2}$/.test(s) ? s.toUpperCase() : null;
}

// ---------------------------------------------------------------- care report
export type ReportRow = {
  date: string; area: string; kind: string; title: string | null; details: Record<string, unknown>; provider: string | null;
  nextDue: string | null; expires: string | null; files: number;
};
type ReportRaw = { occurred_on: string; area_name: string; kind_name: string; title: string | null; details: Record<string, unknown> | null; provider_name: string | null; next_due_on: string | null; expires_on: string | null; file_paths: string[] | null };

export async function careReport(horseId: string, from: string | null, to: string | null, { toShare = false } = {}): Promise<Loaded<ReportRow>> {
  const { sb, userId } = await db();
  if (!userId || !isUuid(horseId)) return { rows: [], state: "ok" };
  const r = await loadRows<ReportRaw>(toShare ? sb.rpc("health_report_to_share", { p_animal: horseId, p_from: from, p_to: to }) : sb.rpc("care_report", { p_animal: horseId, p_area: null, p_from: from, p_to: to }));
  return { state: r.state, rows: r.rows.map((x) => ({ date: x.occurred_on, area: x.area_name, kind: x.kind_name, title: x.title, details: x.details ?? {}, provider: x.provider_name,
    nextDue: x.next_due_on, expires: x.expires_on, files: x.file_paths?.length ?? 0, filePaths: [...new Set([...(x.file_paths ?? []), ...(typeof x.details?.filePath === "string" ? [x.details.filePath] : [])])] })) };
}


// ---------------------------------------------------------------- laminitis checks and daily foot logs
// Saved as care records on the horse (area health): kind 'lameness_check' with details {tool: 'laminitis_check', ...}
// and kind 'digital_pulse' with details {tool: 'foot_log', feet: {lf: {pulse, heat}, ...}}.
export type SavedCheckRow = SavedCheck & { id: string; date: string };
export async function listLaminitisChecks(horseId: string): Promise<Loaded<SavedCheckRow>> {
  const { sb, userId } = await db();
  if (!userId || !isUuid(horseId)) return { rows: [], state: "ok" };
  const r = await loadRows<{ id: string; occurred_on: string; details: Record<string, unknown> | null }>(
    sb.from("care_records").select("id,occurred_on,details").eq("animal_id", horseId).eq("area_code", "health").eq("kind", "lameness_check")
      .order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).limit(200));
  return { state: r.state, rows: r.rows.flatMap((x) => { const c = toSavedCheck(x.details); return c ? [{ ...c, id: x.id, date: x.occurred_on }] : []; }) };
}
export async function addLaminitisCheck(horseId: string, date: string, d: Record<string, unknown>): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.rpc("care_record_add", { p_animal: horseId, p_area: "health", p_kind: "lameness_check", p_occurred_on: date, p_details: { tool: "laminitis_check", ...d }, p_title: "Laminitis check", p_tz: await getTz() });
  const id = (data as { record_id?: string } | null)?.record_id;
  if (error || !id) return savedError(error, "addLaminitisCheck");
  return { ok: true, id };
}

export type FootLogRow = { id: string; date: string; feet: FootLog; note?: string };
const PULSES = ["normal", "strong", "bounding"], HEATS = ["normal", "warm", "hot"];
export function toFootLog(d: Record<string, unknown> | null | undefined): FootLog | null {
  if (!d || d.tool !== "foot_log" || !d.feet || typeof d.feet !== "object") return null;
  const out: FootLog = {};
  for (const k of ["lf", "rf", "lh", "rh"] as const) {
    const f = (d.feet as Record<string, { pulse?: unknown; heat?: unknown } | undefined>)[k];
    if (!f) continue;
    const pulse = PULSES.includes(String(f.pulse)) ? (f.pulse as "normal" | "strong" | "bounding") : undefined;
    const heat = HEATS.includes(String(f.heat)) ? (f.heat as "normal" | "warm" | "hot") : undefined;
    if (pulse || heat) out[k] = { pulse, heat };
  }
  return Object.keys(out).length ? out : null;
}
export async function listFootLogs(horseId: string): Promise<Loaded<FootLogRow>> {
  const { sb, userId } = await db();
  if (!userId || !isUuid(horseId)) return { rows: [], state: "ok" };
  const r = await loadRows<{ id: string; occurred_on: string; details: Record<string, unknown> | null }>(
    sb.from("care_records").select("id,occurred_on,details").eq("animal_id", horseId).eq("area_code", "health").eq("kind", "digital_pulse")
      .order("occurred_on", { ascending: false }).order("created_at", { ascending: false }).limit(400));
  return { state: r.state, rows: r.rows.flatMap((x) => { const f = toFootLog(x.details); return f ? [{ id: x.id, date: x.occurred_on, feet: f, note: typeof x.details?.note === "string" ? x.details.note : undefined }] : []; }) };
}
export async function addFootLog(horseId: string, date: string, feet: FootLog, note: string | null): Promise<Saved> {
  const { sb, userId } = await db();
  if (!userId) return SIGN_IN;
  const { data, error } = await sb.rpc("care_record_add", { p_animal: horseId, p_area: "health", p_kind: "digital_pulse", p_occurred_on: date, p_details: { tool: "foot_log", feet, ...(note ? { note } : {}) }, p_title: "Digital pulse and hoof heat", p_tz: await getTz() });
  const id = (data as { record_id?: string } | null)?.record_id;
  if (error || !id) return savedError(error, "addFootLog");
  return { ok: true, id };
}
