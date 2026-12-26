import "server-only";
import { cache } from "react";
import { supabaseServer } from "@core/supabase/server";
import { searchHorses, getPedigree, RegistryUnavailable, type Ancestor, type HorseHit } from "@/lib/registry";
import { zonedToUtc } from "@/lib/care-dates";
import { bredDayFor, checkPlan, countdown, dayDiff, dueFrom, lastBred, nextCheck, START_RULES, type BreedingRules, type Countdown, type PlannedCheck } from "@/lib/breeding/dates";
import { isMissing, loadRows, type Loaded } from "@core/data/safe";

import { isUuid, me } from "./breeding-shared";
import type { Breeding, BreedingHorse, BreedingRecord, BreedingStatus, Method, StallionDetails } from "./breeding-types";

export * from "./breeding-types";
export { isUuid } from "./breeding-shared";
export { createBreeding, updateBreeding, addBreedingRecord, addBreedingEvent, closeBreedingEvents, planEvents, addMareAnimal, addFoalAnimal, savePlannedCross, deletePlannedCross, saveStallionDetails, requestBooking } from "./breeding-writes";
export type { Saved, NewBreeding } from "./breeding-writes";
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


export async function getStallion(animalId: string): Promise<{ horse: BreedingHorse | null; details: StallionDetails | null; state: Loaded<unknown>["state"] }> {
  if (!isUuid(animalId)) return { horse: null, details: null, state: "ok" };
  const { sb, userId } = await me();
  if (!userId) return { horse: null, details: null, state: "ok" };
  // Owner, editor, manager or the farm he stands at: the database says who works for him.
  const side = await sb.rpc("stallion_side", { p_animal: animalId });
  if (side.error) return { horse: null, details: null, state: "error" };
  if (side.data !== true) return { horse: null, details: null, state: "ok" };
  const [h, d] = await Promise.all([
    loadRows<BreedingHorse>(sb.from("animals").select("id,name,barn_name,sex,color,breed,foal_year,registry_ref").eq("id", animalId).limit(1)),
    loadRows<StallionDetails>(sb.from("stallion_details").select("animal_id,fee_cents,fee_year,fee_note,station_name,methods,season,incentives,accepting_bookings,about,mare_needs,shipping_note,collection_days,order_cutoff_hour,instant_booking,needs_contract,offspring_tag_rule").eq("animal_id", animalId).limit(1)),
  ]);
  return { horse: h.rows[0] ?? null, details: d.rows[0] ?? null, state: h.state === "error" || d.state === "error" ? "error" : h.state };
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

export function boardItem(b: Breeding, records: BreedingRecord[], mine: Set<string>, today: string, r: BreedingRules = START_RULES): BoardItem {
  const recs = recordsFor(records, b.id);
  const lb = lastBred(b.bred_dates);
  const checks = recs.filter((r) => r.kind === "pregnancy_check" || r.kind === "ultrasound").sort((x, y) => y.occurred_on.localeCompare(x.occurred_on));
  const doneDays = lb ? checks.map((c) => dayDiff(lb, c.occurred_on)) : [];
  const live = b.status === "bred" || b.status === "in_foal";
  const due = b.due_on ?? (lb ? dueFrom(lb, r).due : null);
  return {
    breeding: b,
    mareLabel: b.mare_name ?? "Mare",
    stallionLabel: b.stallion_name ?? "Stallion not set",
    side: b.mare_animal_id && mine.has(b.mare_animal_id) ? "mare" : b.stallion_animal_id && mine.has(b.stallion_animal_id) ? "stallion" : "mare",
    lastBredOn: lb,
    due: live ? due : null,
    count: live && lb ? countdown(b.due_on ? bredDayFor(b.due_on, r) : lb, today, r) : null,
    next: live && lb ? nextCheck(lb, doneDays, today, r) : null,
    lastCheck: checks[0] ?? null,
  };
}

/** Board order: what needs the member soonest first (next check or due date), then booked, then the rest. */
export function boardOrder(a: BoardItem, b: BoardItem): number {
  const rank = (i: BoardItem) => (i.breeding.status === "bred" || i.breeding.status === "in_foal" ? 0 : i.breeding.status === "booked" ? 1 : 2);
  const when = (i: BoardItem) => [i.next?.on, i.due].filter(Boolean).sort()[0] ?? "9999";
  return rank(a) - rank(b) || when(a).localeCompare(when(b)) || (a.mareLabel).localeCompare(b.mareLabel);
}

/** The one or two things due soonest across the board: next checks, foal watch and due dates. */
export function soonest(items: BoardItem[], today: string, max = 2, r: BreedingRules = START_RULES): Soonest[] {
  const out: Soonest[] = [];
  for (const it of items) {
    if (it.side === "stallion") continue; // the mare's side keeps her checks
    const id = it.breeding.id;
    if (it.next) out.push({ breedingId: id, label: it.mareLabel, what: it.next.label, on: it.next.on, days: dayDiff(today, it.next.on), tone: "check" });
    if (it.due && it.count && it.breeding.status === "in_foal") {
      const watch = it.lastBredOn ? dueFrom(it.breeding.due_on ? bredDayFor(it.breeding.due_on, r) : it.lastBredOn, r).foalWatch : null;
      if (watch && watch > today) out.push({ breedingId: id, label: it.mareLabel, what: "Foal watch starts", on: watch, days: dayDiff(today, watch), tone: "watch" });
      out.push({ breedingId: id, label: it.mareLabel, what: "Foaling due", on: it.due, days: dayDiff(today, it.due), tone: "due" });
    }
  }
  return out.filter((s) => s.days >= -14).sort((a, b) => a.on.localeCompare(b.on)).slice(0, max);
}

// ---------- Writes ----------


export const money = (cents: number | null | undefined) =>
  cents == null ? "Not set" : (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: cents % 100 ? 2 : 0 });

export const parseDollars = (s: string): number | null => {
  const v = Number(String(s).replace(/[$,\s]/g, ""));
  return Number.isFinite(v) && v >= 0 && v < 10_000_000 ? Math.round(v * 100) : null;
};

export { checkPlan, countdown, dueFrom, lastBred };
