"use server";
import { revalidatePath } from "next/cache";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { isDay, plusDays, semenQuality } from "@/lib/breeding/dates";
import { addBreedingRecord, closeBreedingEvents, deletePlannedCross, getStallion, isMethod, isUuid, myHorses, parseDollars, saveStallionDetails, savePlannedCross, updateBreeding, type BreedingStatus, type Method } from "@/lib/data/breeding";
import { OFFLINE, mine, num, refresh, str, type BreedingResult } from "./actions-shared";
import { numberIn, numberProblem, type NumberRange } from "@/lib/read-number";

// Doses and volume: why the number can't be read ("" when it is empty or fine), and the number.
const why = (f: FormData, k: string, r: NumberRange) => numberProblem(str(f, k, 20), r);
const amount = (f: FormData, k: string, r: NumberRange) => (str(f, k, 20) ? numberIn(str(f, k, 20), r) : null);
const VOLUME_ML: NumberRange = { min: 0, max: 500 };

// ---------- Semen order and arrival ----------

export async function semenAction(_: BreedingResult, f: FormData): Promise<BreedingResult> {
  try {
    const tz = await getTz();
    const today = todayIn(tz);
    const { b, error } = await mine(str(f, "breeding", 40));
    if (!b) return { ok: false, message: error ?? "Not found." };
    const holder = b.mare_animal_id ?? b.stallion_animal_id;
    if (!holder) return { ok: false, message: "This breeding has no horse of yours to keep the record on." };
    const step = str(f, "step", 20) === "arrived" ? "arrived" : "ordered";
    const on = str(f, "on", 10) || today;
    if (!isDay(on) || on > plusDays(today, 1)) return { ok: false, message: "Pick the day (today or earlier)." };
    const motility = num(f, "motility_pct", 0, 100);
    const conc = num(f, "concentration", 0, 2000);
    const bad = why(f, "volume_ml", VOLUME_ML) || why(f, "doses", { min: 0, max: 50 });
    if (bad) return { ok: false, message: bad };
    const vol = amount(f, "volume_ml", VOLUME_ML), doses = amount(f, "doses", { min: 0, max: 50 });
    const temp = num(f, "arrival_temp_f", -320, 120);
    if ([motility, conc, temp].some((v) => Number.isNaN(v))) return { ok: false, message: "Check the numbers: motility 0 to 100%, concentration in million per mL, volume in mL, temperature in °F." };
    const kind = b.method === "frozen" ? "frozen" : "fresh_cooled";
    const q = step === "arrived" ? semenQuality({ kind, motilityPct: motility, concentrationMPerMl: conc, volumeMl: vol, arrivalTempF: temp }) : null;
    const r = await addBreedingRecord({
      animalId: holder, kind: step === "arrived" ? "semen_shipment" : "semen_order", on, tz,
      title: step === "arrived" ? "Semen arrived" : "Semen ordered",
      details: { breeding_id: b.id, side: "mare", carrier: str(f, "carrier", 80) || null, tracking: str(f, "tracking", 80) || null, doses,
        motility_pct: motility, concentration_m_per_ml: conc, volume_ml: vol, arrival_temp_f: temp, quality: q?.level ?? null, findings: str(f, "notes", 1000) || null },
    });
    if (!r.ok) return { ok: false, message: r.error };
    refresh(b.id);
    if (!q) return { ok: true, message: "Order saved. Log the shipment when it arrives to get a quality note." };
    return { ok: true, message: `Arrival saved. ${q.level === "ok" ? "Looks in line with common guidance." : q.level === "watch" ? "Some numbers are a bit outside common guidance: ask your vet." : "Some numbers are well outside common guidance: call your vet before breeding."}` };
  } catch { return { ok: false, message: OFFLINE }; }
}

// ---------- Embryo transfer, contract and stud fee, status ----------

export async function embryoAction(_: BreedingResult, f: FormData): Promise<BreedingResult> {
  try {
    const { b, error } = await mine(str(f, "breeding", 40));
    if (!b) return { ok: false, message: error ?? "Not found." };
    const recipientId = str(f, "recipient_animal_id", 40);
    const horses = await myHorses();
    const rec = horses.rows.find((h) => h.id === recipientId) ?? null;
    const name = rec ? (rec.barn_name?.trim() || rec.name) : str(f, "recipient_name", 120);
    if (!name) return { ok: false, message: "Pick the recipient mare, or type her name or number." };
    const u = await updateBreeding(b.id, { recipient_name: name, recipient_animal_id: rec?.id ?? null, ...(b.method ? {} : { method: "embryo_transfer" as Method }) });
    if (!u.ok) return { ok: false, message: u.error };
    refresh(b.id);
    return { ok: true, message: `Recipient saved: ${name}. Checks and the due date now follow her pregnancy.` };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function feeAction(_: BreedingResult, f: FormData): Promise<BreedingResult> {
  try {
    const tz = await getTz();
    const today = todayIn(tz);
    const { b, error } = await mine(str(f, "breeding", 40));
    if (!b) return { ok: false, message: error ?? "Not found." };
    const step = str(f, "step", 20);
    if (step === "payment") {
      const cents = parseDollars(str(f, "amount", 20));
      if (!cents) return { ok: false, message: "Type the amount paid, like 1250." };
      const on = str(f, "on", 10) || today;
      if (!isDay(on)) return { ok: false, message: "Pick the day it was paid." };
      const u = await updateBreeding(b.id, { fee_paid_cents: (b.fee_paid_cents ?? 0) + cents });
      if (!u.ok) return { ok: false, message: u.error };
      const holder = b.mare_animal_id ?? b.stallion_animal_id;
      if (holder) await addBreedingRecord({ animalId: holder, kind: "stallion_booking", on, tz, title: "Stud fee payment",
        details: { breeding_id: b.id, payment_cents: cents, paid_by: str(f, "how", 40) || null } }).catch(() => null);
      refresh(b.id);
      return { ok: true, message: "Payment recorded. HorseGPT doesn't take payment; this is your own record." };
    }
    const feeIn = str(f, "fee", 20);
    const fee = feeIn ? parseDollars(feeIn) : null;
    if (feeIn && fee == null) return { ok: false, message: "The stud fee should be dollars, like 2500." };
    const contract = str(f, "contract_id", 40);
    const u = await updateBreeding(b.id, { fee_cents: fee, contract_id: isUuid(contract) ? contract : null });
    if (!u.ok) return { ok: false, message: u.error };
    refresh(b.id);
    return { ok: true, message: "Fee and contract saved." };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function statusAction(_: BreedingResult, f: FormData): Promise<BreedingResult> {
  try {
    const { b, error } = await mine(str(f, "breeding", 40));
    if (!b) return { ok: false, message: error ?? "Not found." };
    const s = str(f, "status", 20) as BreedingStatus;
    if (!["cancelled", "lost", "open", "bred", "booked"].includes(s)) return { ok: false, message: "Pick a status." };
    const u = await updateBreeding(b.id, { status: s });
    if (!u.ok) return { ok: false, message: u.error };
    if (s === "cancelled" || s === "lost" || s === "open") await closeBreedingEvents(b.id, ["due", "foal_watch", "check"]);
    refresh(b.id);
    return { ok: true, message: "Status changed." };
  } catch { return { ok: false, message: OFFLINE }; }
}

// ---------- Stallion side ----------

export async function stallionDetailsAction(_: BreedingResult, f: FormData): Promise<BreedingResult> {
  try {
    const id = str(f, "stallion", 40);
    const s = await getStallion(id);
    if (!s.horse) return { ok: false, message: "That stallion isn't one of your horses." };
    const feeIn = str(f, "fee", 20);
    const fee = feeIn ? parseDollars(feeIn) : null;
    if (feeIn && fee == null) return { ok: false, message: "The stud fee should be dollars, like 2500." };
    const methods = f.getAll("methods").map(String).filter(isMethod);
    const year = num(f, "fee_year", 1950, 2100);
    if (Number.isNaN(year)) return { ok: false, message: "The fee year should be like 2027." };
    const r = await saveStallionDetails(id, {
      fee_cents: fee, fee_year: year, fee_note: str(f, "fee_note", 300) || null, station_name: str(f, "station_name", 120) || null,
      methods, season: str(f, "season", 60) || null, incentives: (s.details?.incentives ?? []), accepting_bookings: f.get("accepting") === "on",
    });
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath(`/breeding/stallion/${id}`);
    return { ok: true, message: f.get("accepting") === "on" ? "Saved. He shows in the stallion directory for members to request." : "Saved. He's hidden from the directory." };
  } catch { return { ok: false, message: OFFLINE }; }
}

/** Stallion side: a collection, or a shipment out to a mare's owner. */
export async function stallionRecordAction(_: BreedingResult, f: FormData): Promise<BreedingResult> {
  try {
    const tz = await getTz();
    const today = todayIn(tz);
    const id = str(f, "stallion", 40);
    const s = await getStallion(id);
    if (!s.horse) return { ok: false, message: "That stallion isn't one of your horses." };
    const step = str(f, "step", 20);
    const on = str(f, "on", 10) || today;
    if (!isDay(on) || on > plusDays(today, 1)) return { ok: false, message: "Pick the day (today or earlier)." };
    const motility = num(f, "motility_pct", 0, 100);
    const conc = num(f, "concentration", 0, 2000);
    const bad = why(f, "volume_ml", VOLUME_ML) || why(f, "doses", { min: 0, max: 100 });
    if (bad) return { ok: false, message: bad };
    const vol = amount(f, "volume_ml", VOLUME_ML), doses = amount(f, "doses", { min: 0, max: 100 });
    if ([motility, conc].some((v) => Number.isNaN(v))) return { ok: false, message: "Check the numbers: motility 0 to 100%, concentration in million per mL, volume in mL." };
    const breedingId = str(f, "breeding", 40);
    const shipment = step === "shipment";
    const r = await addBreedingRecord({
      animalId: id, kind: shipment ? "semen_shipment" : "collection", on, tz,
      title: shipment ? `Shipped to ${str(f, "to", 120) || "a mare"}` : "Collection",
      details: { side: "stallion", breeding_id: isUuid(breedingId) ? breedingId : undefined, to: str(f, "to", 120) || null, carrier: str(f, "carrier", 80) || null,
        tracking: str(f, "tracking", 80) || null, motility_pct: motility, concentration_m_per_ml: conc, volume_ml: vol, doses, findings: str(f, "notes", 1000) || null },
    });
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath(`/breeding/stallion/${id}`);
    return { ok: true, message: shipment ? "Shipment saved." : "Collection saved." };
  } catch { return { ok: false, message: OFFLINE }; }
}

// ---------- Planned crosses ----------

export async function savePlanAction(_: BreedingResult, f: FormData): Promise<BreedingResult> {
  try {
    const parse = (v: string) => {
      const [k, ref] = v.split(":");
      return { animal: k === "a" && isUuid(ref) ? ref : null, registry: k === "r" && ref ? ref.slice(0, 80) : null };
    };
    const m = parse(str(f, "mare", 120));
    const s = parse(str(f, "stallion", 120));
    if (!(m.animal || m.registry) || !(s.animal || s.registry)) return { ok: false, message: "Pick both horses from your horses or the registry to save the cross." };
    const r = await savePlannedCross({ mare_animal_id: m.animal, mare_registry_id: m.registry, stallion_animal_id: s.animal, stallion_registry_id: s.registry,
      label: str(f, "label", 120) || "Planned cross", note: str(f, "note", 2000) || null });
    if (!r.ok) return { ok: false, message: r.error };
    revalidatePath("/breeding/plan");
    return { ok: true, message: "Cross saved to your plans." };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function deletePlanAction(_: BreedingResult, f: FormData): Promise<BreedingResult> {
  const r = await deletePlannedCross(str(f, "id", 40)).catch(() => ({ ok: false as const, error: OFFLINE }));
  if (!r.ok) return { ok: false, message: r.error };
  revalidatePath("/breeding/plan");
  return { ok: true, message: "Removed." };
}
