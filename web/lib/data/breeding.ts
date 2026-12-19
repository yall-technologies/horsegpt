import "server-only";
import { cache } from "react";
import { supabaseServer } from "@core/supabase/server";
import { searchHorses, getPedigree, RegistryUnavailable, type Ancestor, type HorseHit } from "@/lib/registry";
import { zonedToUtc } from "@/lib/care-dates";
import { checkPlan, countdown, dayDiff, dueFrom, lastBred, nextCheck, type Countdown, type PlannedCheck } from "@/lib/breeding/dates";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";

import { need } from "../../src/core/data/need.ts";
// Breeding and foaling: the mare side and the stallion side of a member's breedings, their checks, foals,
// stallion collections and shipments, planned crosses. Contract: Wave 4 contract Doc https://docs.google.com/document/d/1W9c1COi9jnZBxIAjaYGAV7Vc1Z_AXrfth4AJ_u8CFtA (section B, breeding).
//   breedings (20261216120000 + wave 4 columns recipient_name, recipient_animal_id, contract_id, fee_cents,
//     fee_paid_cents): direct select / insert / update under row security (mare side and stallion side only).
//   care_record_add(p_animal, 'breeding', p_kind, ...): heat_cycle, breeding, ultrasound, pregnancy_check, foaling,
//     foal_check, foal_registration, stallion_booking, collection, semen_shipment, semen_order. details.breeding_id
//     ties a record to its breeding. p_next_due_on puts the next one on the calendar.
//   calendar_events: due date, foal watch and first check, source_table 'breedings'.
//   stallion_details, planned_crosses, client_contracts (kind 'breeding'): direct, under row security.
//   stallion_directory, stallion_booking_request: rpc (wave 4).

export type BreedingStatus = "booked" | "bred" | "in_foal" | "open" | "lost" | "foaled" | "cancelled";
export const METHODS = [
  ["live_cover", "Live cover"], ["fresh_cooled", "Fresh cooled (shipped)"], ["frozen", "Frozen"], ["ai_on_farm", "AI on the farm"],
  ["embryo_transfer", "Embryo transfer"], ["icsi", "ICSI"],
] as const;
export type Method = (typeof METHODS)[number][0];
export const methodLabel = (m: string | null | undefined) => METHODS.find(([k]) => k === m)?.[1] ?? "Method not set";
export const isMethod = (s: string): s is Method => METHODS.some(([k]) => k === s);

export const STATUS_WORDS: Record<BreedingStatus, string> = {
  booked: "Booked", bred: "Bred, not checked yet", in_foal: "In foal", open: "Open (not in foal)", lost: "Lost the pregnancy",
  foaled: "Foaled", cancelled: "Cancelled",
};

export type Breeding = {
  id: string; season_year: number;
  mare_animal_id: string | null; mare_registry_id: string | null; mare_name: string | null;
  stallion_animal_id: string | null; stallion_registry_id: string | null; stallion_name: string | null;
  method: Method | null; bred_dates: string[]; status: BreedingStatus;
  checked_on: string | null; due_on: string | null; foaled_on: string | null;
  foal_animal_id: string | null; foal_sex: "filly" | "colt" | "unknown" | null; foal_color: string | null;
  notes: string | null; created_by: string; created_at: string; updated_at?: string;
  recipient_name?: string | null; recipient_animal_id?: string | null; contract_id?: string | null;
  fee_cents?: number | null; fee_paid_cents?: number | null;
};

export type BreedingRecord = {
  id: string; animal_id: string; kind: string; occurred_on: string; title: string | null;
  details: Record<string, unknown>; next_due_on: string | null; created_at: string;
};

export type BreedingHorse = { id: string; name: string; barn_name: string | null; sex: string | null; color: string | null; breed: string | null; foal_year: number | null; registry_ref: string | null };

const me = cache(async () => {
  const sb = await supabaseServer();
  const { data } = await sb.auth.getUser().catch(() => ({ data: { user: null } }));
  return { sb, userId: data.user?.id ?? null };
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: unknown): s is string => typeof s === "string" && UUID.test(s);

// ---------- Reads ----------

/** My breedings (mare side and stallion side), newest season first. */
export async function listBreedings(opts: { season?: number | null; stallionId?: string | null } = {}): Promise<Loaded<Breeding>> {
  const { sb, userId } = await me();
  if (!userId) return { rows: [], state: "ok" };
  let q = sb.from("breedings").select("*");
  if (opts.season) q = q.eq("season_year", opts.season);
  if (opts.stallionId) q = q.eq("stallion_animal_id", opts.stallionId);
  const r = await loadRows<Breeding>(q.order("season_year", { ascending: false }).order("created_at", { ascending: false }).limit(400));
  return { ...r, rows: r.rows.map(clean) };
}

const clean = (b: Breeding): Breeding => ({ ...b, bred_dates: Array.isArray(b.bred_dates) ? b.bred_dates.filter(Boolean).sort() : [] });

export async function getBreeding(id: string): Promise<{ row: Breeding | null; state: Loaded<Breeding>["state"] }> {
  if (!isUuid(id)) return { row: null, state: "ok" };
  const { sb } = await me();
  const r = await loadRows<Breeding>(sb.from("breedings").select("*").eq("id", id).limit(1));
  return { row: r.rows[0] ? clean(r.rows[0]) : null, state: r.state };
}

/** Breeding-area records for these horses (checks, heats, foaling, foal checks, collections...). Newest first. */
export async function listBreedingRecords(animalIds: (string | null | undefined)[], limit = 500): Promise<Loaded<BreedingRecord>> {
  const ids = [...new Set(animalIds.filter(isUuid))];
  if (!ids.length) return { rows: [], state: "ok" };
  const { sb } = await me();
  const r = await loadRows<BreedingRecord>(sb.from("care_records").select("id,animal_id,kind,occurred_on,title,details,next_due_on,created_at")
    .eq("area_code", "breeding").in("animal_id", ids).order("occurred_on", { ascending: false }).limit(limit));
  return { ...r, rows: r.rows.map((x) => ({ ...x, details: x.details && typeof x.details === "object" ? x.details : {} })) };
}

export const recordsFor = (records: BreedingRecord[], breedingId: string) => records.filter((r) => r.details?.breeding_id === breedingId);

/** My horses (for picking a mare or a foal's parents). */
export const myHorses = cache(async (): Promise<Loaded<BreedingHorse>> => {
  const { sb, userId } = await me();
  if (!userId) return { rows: [], state: "ok" };
  return loadRows<BreedingHorse>(sb.from("animals").select("id,name,barn_name,sex,color,breed,foal_year,registry_ref")
    .eq("owner_id", userId).is("hidden_at", null).order("name").limit(500));
});

/** My own stallions (stallion side: bookings, collections, shipments). */
export const myStallions = cache(async (): Promise<Loaded<BreedingHorse>> => {
  const { sb, userId } = await me();
  if (!userId) return { rows: [], state: "ok" };
  return loadRows<BreedingHorse>(sb.from("animals").select("id,name,barn_name,sex,color,breed,foal_year,registry_ref")
    .eq("owner_id", userId).eq("sex", "stallion").is("hidden_at", null).order("name").limit(100));
});

export const isMareLike = (h: { sex: string | null }) => !h.sex || ["mare", "filly", "unknown"].includes(h.sex);
export const horseLabel = (h: { name: string; barn_name?: string | null }) => (h.barn_name?.trim() ? `${h.barn_name.trim()} (${h.name})` : h.name);

export type StallionDetails = {
  animal_id: string; fee_cents: number | null; fee_year: number | null; fee_note: string | null; station_name: string | null;
  methods: string[]; season: string | null; incentives: string[]; accepting_bookings: boolean;
};

export async function getStallion(animalId: string): Promise<{ horse: BreedingHorse | null; details: StallionDetails | null; state: Loaded<unknown>["state"] }> {
  if (!isUuid(animalId)) return { horse: null, details: null, state: "ok" };
  const { sb, userId } = await me();
  if (!userId) return { horse: null, details: null, state: "ok" };
  const [h, d] = await Promise.all([
    loadRows<BreedingHorse>(sb.from("animals").select("id,name,barn_name,sex,color,breed,foal_year,registry_ref").eq("id", animalId).eq("owner_id", userId).limit(1)),
    loadRows<StallionDetails>(sb.from("stallion_details").select("animal_id,fee_cents,fee_year,fee_note,station_name,methods,season,incentives,accepting_bookings").eq("animal_id", animalId).limit(1)),
  ]);
  return { horse: h.rows[0] ?? null, details: d.rows[0] ?? null, state: h.state === "error" ? "error" : h.state };
}

export type PlannedCross = {
  id: string; mare_animal_id: string | null; mare_registry_id: string | null; stallion_animal_id: string | null;
  stallion_registry_id: string | null; label: string | null; note: string | null; created_at: string;
};
export async function listPlannedCrosses(): Promise<Loaded<PlannedCross>> {
  const { sb, userId } = await me();
  if (!userId) return { rows: [], state: "ok" };
  return loadRows<PlannedCross>(sb.from("planned_crosses").select("id,mare_animal_id,mare_registry_id,stallion_animal_id,stallion_registry_id,label,note,created_at")
    .eq("owner_id", userId).order("created_at", { ascending: false }).limit(50));
}

export type Contract = { id: string; title: string; status: string; animal_id: string | null };
export async function listBreedingContracts(): Promise<Loaded<Contract>> {
  const { sb } = await me();
  return loadRows<Contract>(sb.from("client_contracts").select("id,title,status,animal_id").eq("kind", "breeding").order("created_at", { ascending: false }).limit(100));
}

export type DirectoryStallion = {
  animal_id: string; name: string; breed: string | null; color: string | null; foal_year: number | null; fee_cents: number | null;
  fee_year: number | null; methods: string[] | null; incentives: string[] | null; station_name: string | null; state: string | null;
  standing_profile_slug: string | null; registry_ref: string | null;
};
export async function stallionDirectory(q: string, limit = 8): Promise<Loaded<DirectoryStallion>> {
  const { sb } = await me();
  return loadRows<DirectoryStallion>(sb.rpc("stallion_directory", { p_q: q.trim().slice(0, 80) || null, p_method: null, p_state: null, p_limit: limit }));
}

/** Registry horses by name (for a stallion or mare that isn't one of mine). */
export async function registrySearch(q: string): Promise<{ rows: HorseHit[]; problem: string | null }> {
  const s = q.trim();
  if (s.length < 2) return { rows: [], problem: null };
  try { return { rows: (await searchHorses(s)).slice(0, 10), problem: null }; }
  catch (e) { return { rows: [], problem: e instanceof RegistryUnavailable ? e.message : "Horse records could not be read right now." }; }
}

export async function registryPedigree(horseId: string): Promise<{ rows: Ancestor[]; problem: string | null }> {
  try { return { rows: await getPedigree(horseId), problem: null }; }
  catch (e) { return { rows: [], problem: e instanceof RegistryUnavailable ? e.message : "Horse records could not be read right now." }; }
}

// ---------- Board ----------

export type BoardItem = {
  breeding: Breeding;
  mareLabel: string; stallionLabel: string; side: "mare" | "stallion";
  lastBredOn: string | null; due: string | null; count: Countdown | null;
  next: PlannedCheck | null; lastCheck: BreedingRecord | null;
};

export type Soonest = { breedingId: string; label: string; what: string; on: string; days: number; tone: "check" | "due" | "watch" | "heat" };

export function boardItem(b: Breeding, records: BreedingRecord[], mine: Set<string>, today: string): BoardItem {
  const recs = recordsFor(records, b.id);
  const lb = lastBred(b.bred_dates);
  const checks = recs.filter((r) => r.kind === "pregnancy_check" || r.kind === "ultrasound").sort((x, y) => y.occurred_on.localeCompare(x.occurred_on));
  const doneDays = lb ? checks.map((c) => dayDiff(lb, c.occurred_on)) : [];
  const live = b.status === "bred" || b.status === "in_foal";
  const due = b.due_on ?? (lb ? dueFrom(lb).due : null);
  return {
    breeding: b,
    mareLabel: b.mare_name ?? "Mare",
    stallionLabel: b.stallion_name ?? "Stallion not set",
    side: b.mare_animal_id && mine.has(b.mare_animal_id) ? "mare" : b.stallion_animal_id && mine.has(b.stallion_animal_id) ? "stallion" : "mare",
    lastBredOn: lb,
    due: live ? due : null,
    count: live && lb ? countdown(b.due_on ? addBack(b.due_on) : lb, today) : null,
    next: live && lb ? nextCheck(lb, doneDays, today) : null,
    lastCheck: checks[0] ?? null,
  };
}

// due_on overrides the computed date (the vet's date): count back 340 days so the countdown matches it.
const addBack = (due: string) => { const d = new Date(`${due}T00:00:00Z`); d.setUTCDate(d.getUTCDate() - 340); return d.toISOString().slice(0, 10); };

/** Board order: what needs the member soonest first (next check or due date), then booked, then the rest. */
export function boardOrder(a: BoardItem, b: BoardItem): number {
  const rank = (i: BoardItem) => (i.breeding.status === "bred" || i.breeding.status === "in_foal" ? 0 : i.breeding.status === "booked" ? 1 : 2);
  const when = (i: BoardItem) => [i.next?.on, i.due].filter(Boolean).sort()[0] ?? "9999";
  return rank(a) - rank(b) || when(a).localeCompare(when(b)) || (a.mareLabel).localeCompare(b.mareLabel);
}

/** The one or two things due soonest across the board: next checks, foal watch and due dates. */
export function soonest(items: BoardItem[], today: string, max = 2): Soonest[] {
  const out: Soonest[] = [];
  for (const it of items) {
    if (it.side === "stallion") continue; // the mare's side keeps her checks
    const id = it.breeding.id;
    if (it.next) out.push({ breedingId: id, label: it.mareLabel, what: it.next.label, on: it.next.on, days: dayDiff(today, it.next.on), tone: "check" });
    if (it.due && it.count && it.breeding.status === "in_foal") {
      const watch = it.lastBredOn ? dueFrom(it.breeding.due_on ? addBack(it.breeding.due_on) : it.lastBredOn).foalWatch : null;
      if (watch && watch > today) out.push({ breedingId: id, label: it.mareLabel, what: "Foal watch starts", on: watch, days: dayDiff(today, watch), tone: "watch" });
      out.push({ breedingId: id, label: it.mareLabel, what: "Foaling due", on: it.due, days: dayDiff(today, it.due), tone: "due" });
    }
  }
  return out.filter((s) => s.days >= -14).sort((a, b) => a.on.localeCompare(b.on)).slice(0, max);
}

// ---------- Writes ----------

export type Saved<T = string> = { ok: true; id: T; note?: string } | { ok: false; error: string; missing?: boolean };
const FAILED = "That didn't save. Check your signal and try again.";
const NOT_ON = "Saving this isn't switched on yet. Nothing was lost: try again later.";
const failed = (e: { code?: string; message?: string } | null, where: string): { ok: false; error: string; missing?: boolean } => {
  console.error(`[breeding] ${where}:`, e?.message ?? e);
  if (isMissing(e)) return { ok: false, error: NOT_ON, missing: true };
  if (e?.code === "42501") return { ok: false, error: "You can only change breedings for your own horses." };
  return { ok: false, error: FAILED };
};

// Wave 4 columns: if the backend hasn't added them yet, save the rest and say so.
const W4_COLS = ["recipient_name", "recipient_animal_id", "contract_id", "fee_cents", "fee_paid_cents"] as const;
const dropW4 = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([k]) => !(W4_COLS as readonly string[]).includes(k)));
const colMissing = (e: { code?: string; message?: string } | null) => Boolean(e && (e.code === "42703" || e.code === "PGRST204" || /column/i.test(e.message ?? "")));

export type NewBreeding = {
  season_year: number; mare_animal_id: string | null; mare_registry_id: string | null; mare_name: string | null;
  stallion_animal_id: string | null; stallion_registry_id: string | null; stallion_name: string | null;
  method: Method | null; bred_dates: string[]; status: BreedingStatus; notes: string | null;
  recipient_name?: string | null; recipient_animal_id?: string | null; fee_cents?: number | null;
};

export async function createBreeding(b: NewBreeding): Promise<Saved> {
  const { sb, userId } = await me();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const row: Record<string, unknown> = { ...b };
  for (const k of W4_COLS) if (row[k] == null) delete row[k];
  let { data, error } = await sb.from("breedings").insert(row).select("id").single();
  let note: string | undefined;
  if (error && colMissing(error) && Object.keys(row).some((k) => (W4_COLS as readonly string[]).includes(k))) {
    ({ data, error } = await sb.from("breedings").insert(dropW4(row)).select("id").single());
    note = "The fee and recipient mare will save once that part is switched on.";
  }
  if (error || !data) return failed(error, "createBreeding");
  return { ok: true, id: (data as { id: string }).id, note };
}

export async function updateBreeding(id: string, patch: Partial<Breeding>): Promise<Saved> {
  if (!isUuid(id)) return { ok: false, error: "That breeding wasn't found." };
  const { sb, userId } = await me();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const row = { ...patch } as Record<string, unknown>;
  delete row.id; delete row.created_by; delete row.created_at; delete row.mare_animal_id; delete row.stallion_animal_id;
  let { error } = await sb.from("breedings").update(row).eq("id", id);
  if (error && colMissing(error) && Object.keys(row).some((k) => (W4_COLS as readonly string[]).includes(k))) {
    const rest = dropW4(row);
    if (!Object.keys(rest).length) return { ok: false, error: NOT_ON, missing: true };
    ({ error } = await sb.from("breedings").update(rest).eq("id", id));
  }
  if (error) return failed(error, "updateBreeding");
  return { ok: true, id };
}

/** A breeding-area record through care_record_add (puts next_due_on on the calendar). */
export async function addBreedingRecord(r: {
  animalId: string; kind: string; on: string; title?: string | null; details: Record<string, unknown>; nextDueOn?: string | null; tz: string;
}): Promise<Saved> {
  if (!isUuid(r.animalId)) return { ok: false, error: "Pick one of your horses first." };
  const { sb, userId } = await me();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.rpc("care_record_add", {
    p_animal: r.animalId, p_area: "breeding", p_kind: r.kind, p_occurred_on: r.on, p_details: r.details,
    p_title: r.title ?? null, p_next_due_on: r.nextDueOn ?? null, p_tz: r.tz, p_remind_minutes: r.nextDueOn ? [24 * 60] : [],
  });
  if (error) return failed(error, `care_record_add ${r.kind}`);
  const id = (data as { record_id?: string } | null)?.record_id ?? "";
  return { ok: true, id };
}

/** A dated item on the shared calendar, tied to the breeding (skipped when it's already there). */
export async function addBreedingEvent(e: { breedingId: string; animalId: string | null; kind: "check" | "due" | "foal_watch" | "milestone" | "heat"; title: string; on: string; tz: string; recordKind?: string | null }): Promise<Saved> {
  const { sb, userId } = await me();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const have = await sb.from("calendar_events").select("id").eq("source_table", "breedings").eq("source_id", e.breedingId).eq("kind", e.kind).eq("title", e.title).limit(1);
  if (!have.error && have.data?.length) return { ok: true, id: (have.data[0] as { id: string }).id };
  const { data, error } = await sb.from("calendar_events").insert({
    animal_id: isUuid(e.animalId) ? e.animalId : null, area_code: "breeding", kind: e.kind, title: e.title.slice(0, 200),
    starts_at: zonedToUtc(e.on, null, e.tz), all_day: true, tz: e.tz, record_kind: e.recordKind ?? null,
    source_table: "breedings", source_id: e.breedingId,
  }).select("id").single();
  if (error || !data) return failed(error, "calendar_events insert");
  return { ok: true, id: (data as { id: string }).id };
}

/** Close the due-date items once the mare has foaled or the breeding ended. */
export async function closeBreedingEvents(breedingId: string, kinds: string[]): Promise<void> {
  const { sb } = await me();
  const { error } = await sb.from("calendar_events").update({ status: "done" }).eq("source_table", "breedings").eq("source_id", breedingId).in("kind", kinds).eq("status", "open");
  if (error && !isMissing(error)) console.error("[breeding] close events:", error.message);
}

/** Calendar items for a fresh breeding: the first check now; due date and foal watch once she's in foal. */
export async function planEvents(b: Pick<Breeding, "id" | "mare_animal_id" | "mare_name" | "bred_dates" | "due_on" | "status">, tz: string, today: string) {
  const lb = lastBred(b.bred_dates);
  if (!lb) return;
  const mare = b.mare_name ?? "Mare";
  if (b.status === "bred") {
    const first = need(checkPlan(lb)[0], "checkPlan(lb)[0]");
    if (first.on >= today) await addBreedingEvent({ breedingId: b.id, animalId: b.mare_animal_id, kind: "check", title: `${mare}: ${first.label}`, on: first.on, tz, recordKind: "ultrasound" });
  }
  if (b.status === "in_foal") {
    const d = dueFrom(lb);
    const due = b.due_on ?? d.due;
    if (d.foalWatch >= today) await addBreedingEvent({ breedingId: b.id, animalId: b.mare_animal_id, kind: "foal_watch", title: `${mare}: foal watch starts`, on: d.foalWatch, tz });
    if (due >= today) await addBreedingEvent({ breedingId: b.id, animalId: b.mare_animal_id, kind: "due", title: `${mare}: foaling due`, on: due, tz, recordKind: "foaling" });
  }
}

/** A mare typed on /breeding/new that isn't in My horses yet: add her (private to the member) so the breeding is tracked on her. */
export async function addMareAnimal(name: string): Promise<Saved> {
  const { sb, userId } = await me();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("animals").insert({ name: name.slice(0, 120), sex: "mare" }).select("id").single();
  if (error || !data) return failed(error, "add mare");
  return { ok: true, id: (data as { id: string }).id };
}

export async function addFoalAnimal(f: { name: string; sex: "filly" | "colt" | "unknown"; color: string | null; foalYear: number; sire: string | null; dam: string | null; breed: string | null }): Promise<Saved> {
  const { sb, userId } = await me();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("animals").insert({
    name: f.name, sex: f.sex === "unknown" ? "unknown" : f.sex, color: f.color, foal_year: f.foalYear, sire: f.sire, dam: f.dam, breed: f.breed,
  }).select("id").single();
  if (error || !data) return failed(error, "add foal");
  return { ok: true, id: (data as { id: string }).id };
}

export async function savePlannedCross(c: { mare_animal_id: string | null; mare_registry_id: string | null; stallion_animal_id: string | null; stallion_registry_id: string | null; label: string; note: string | null }): Promise<Saved> {
  const { sb, userId } = await me();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.from("planned_crosses").insert(c).select("id").single();
  if (error || !data) return failed(error, "planned_crosses insert");
  return { ok: true, id: (data as { id: string }).id };
}

export async function deletePlannedCross(id: string): Promise<Saved> {
  if (!isUuid(id)) return { ok: false, error: "Not found." };
  const { sb } = await me();
  const { error } = await sb.from("planned_crosses").delete().eq("id", id);
  if (error) return failed(error, "planned_crosses delete");
  return { ok: true, id };
}

export async function saveStallionDetails(animalId: string, d: Omit<StallionDetails, "animal_id">): Promise<Saved> {
  const { sb, userId } = await me();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  // Update first (members can't change animal_id); insert when this stallion has no row yet.
  const up = await sb.from("stallion_details").update(d).eq("animal_id", animalId).select("animal_id");
  if (up.error) return failed(up.error, "stallion_details update");
  if (!up.data?.length) {
    const { error } = await sb.from("stallion_details").insert({ animal_id: animalId, ...d });
    if (error) return failed(error, "stallion_details insert");
  }
  return { ok: true, id: animalId };
}

export async function requestBooking(r: { stallion: string; mareAnimal: string | null; mareName: string | null; mareRegistryId: string | null; method: Method | null; season: number; note: string | null }): Promise<Saved> {
  const { sb, userId } = await me();
  if (!userId) return { ok: false, error: "Sign in again to save." };
  const { data, error } = await sb.rpc("stallion_booking_request", {
    p_stallion: r.stallion, p_mare_animal: r.mareAnimal, p_mare_name: r.mareName, p_mare_registry_id: r.mareRegistryId,
    p_method: r.method, p_season_year: r.season, p_note: r.note,
  });
  if (error) {
    if (/HG_|not accepting|own/i.test(error.message ?? "") && !isMissing(error)) return { ok: false, error: error.message.replace(/^HG_[A-Z_]+:\s*/, "") };
    return failed(error, "stallion_booking_request");
  }
  return { ok: true, id: String(data ?? "") };
}

export const money = (cents: number | null | undefined) =>
  cents == null ? "Not set" : (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: cents % 100 ? 2 : 0 });

export const parseDollars = (s: string): number | null => {
  const v = Number(String(s).replace(/[$,\s]/g, ""));
  return Number.isFinite(v) && v >= 0 && v < 10_000_000 ? Math.round(v * 100) : null;
};

export { checkPlan, countdown, dueFrom, lastBred };
