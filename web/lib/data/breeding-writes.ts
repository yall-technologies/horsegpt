import "server-only";
import { zonedToUtc } from "@/lib/care-dates";
import { checkPlan, dueFrom, lastBred } from "@/lib/breeding/dates";
import { isMissing } from "@core/data/safe";
import { need } from "../../src/core/data/need.ts";
import { isUuid, me } from "./breeding-shared";
import type { Breeding, BreedingStatus, Method, StallionDetails } from "./breeding-types";

export type Saved<T = string> = { ok: true; id: T; note?: string } | { ok: false; error: string; missing?: boolean };
const FAILED = "That didn't save. Check your signal and try again.";
const NOT_ON = "Saving this isn't switched on yet. Nothing was lost: try again later.";
const failed = (e: { code?: string; message?: string } | null, where: string): { ok: false; error: string; missing?: boolean } => {
  console.error(`[breeding] ${where}:`, e?.message ?? e);
  if (isMissing(e)) return { ok: false, error: NOT_ON, missing: true };
  if (e?.code === "42501") return { ok: false, error: "You can only change breedings for your own horses." };
  if (/HG_NOT_STALLION/.test(e?.message ?? "")) return { ok: false, error: "Only a stallion can take bookings. Set his sex to stallion on his horse page first." };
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
