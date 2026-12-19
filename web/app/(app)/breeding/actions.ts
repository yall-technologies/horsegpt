"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { checkPlan, dayDiff, dueFrom, foalMilestones, isDay, lastBred, nextHeat, plusDays, semenQuality } from "@/lib/breeding/dates";
import { cleanCameraUrl, isCheckHours, signWords, typedNumber, hasAnySign, type Signs } from "@/lib/breeding/foal-watch";
import { searchEntities } from "@/lib/data/entities";
import {
  addBreedingEvent, addBreedingRecord, addFoalAnimal, addMareAnimal, closeBreedingEvents, createBreeding, deletePlannedCross, getBreeding, getStallion,
  isMethod, isUuid, money, myHorses, parseDollars, planEvents, registrySearch, requestBooking, saveStallionDetails, stallionDirectory,
  savePlannedCross, updateBreeding, type Breeding, type BreedingStatus, type Method,
} from "@/lib/data/breeding";

// Every write from the breeding screens. Each returns a plain-words result the form shows (and reads out).
export type BreedingResult = { ok: boolean; message: string } | null;

const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const num = (f: FormData, k: string, min: number, max: number): number | null => {
  const s = str(f, k, 20).replace(/,/g, "");
  if (!s) return null;
  const v = Number(s);
  return Number.isFinite(v) && v >= min && v <= max ? v : NaN;
};
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again when you're back online.";

function refresh(id?: string) {
  revalidatePath("/breeding");
  if (id) revalidatePath(`/breeding/${id}`);
  revalidatePath("/calendar");
  revalidatePath("/today");
}

async function mine(id: string): Promise<{ b: Breeding | null; error: string | null }> {
  const r = await getBreeding(id);
  if (r.state === "error") return { b: null, error: "That breeding couldn't be read. Try again in a minute." };
  if (!r.row) return { b: null, error: "That breeding wasn't found, or it isn't one of yours." };
  return { b: r.row, error: null };
}

// ---------- Track a breeding ----------

/** /breeding/new: mare, stallion (mine, directory, registry or typed), method and dates. Goes to the new timeline. */
export async function createBreedingAction(_: BreedingResult, f: FormData): Promise<BreedingResult> {
  const tz = await getTz();
  const today = todayIn(tz);
  const horses = await myHorses();
  const mareId = str(f, "mare", 40);
  const mareHorse = horses.rows.find((h) => h.id === mareId) ?? null;
  const mareTyped = str(f, "mare_name", 120);
  const stallionPick = str(f, "stallion", 160); // "a:<uuid>|name", "d:<uuid>|name", "r:<registry id>|name", or "" (typed)
  const stallionTyped = str(f, "stallion_name", 120);
  const method = str(f, "method", 20);
  const dates = f.getAll("bred_on").map((v) => String(v).trim()).filter(isDay).filter((d) => d <= plusDays(today, 1));
  const booking = str(f, "booking", 40);
  const note = str(f, "notes", 2000) || null;

  if (!mareHorse && !mareTyped) return { ok: false, message: "Pick the mare, or type her name." };
  let stallion_animal_id: string | null = null, stallion_registry_id: string | null = null, stallion_name: string | null = null;
  const [kind, rest = ""] = stallionPick.split(":");
  const [ref, ...nameParts] = rest.split("|");
  const pickedName = nameParts.join("|").trim();
  if (kind === "a" && isUuid(ref)) { stallion_animal_id = ref; stallion_name = pickedName || null; }
  else if (kind === "d" && isUuid(ref)) { stallion_animal_id = ref; stallion_name = pickedName || null; }
  else if (kind === "r" && ref) { stallion_registry_id = ref.slice(0, 80); stallion_name = pickedName || null; }
  if (!stallion_name) stallion_name = stallionTyped || null;
  if (!stallion_name && !stallion_animal_id) return { ok: false, message: "Pick the stallion, or type his name." };
  if (method && !isMethod(method)) return { ok: false, message: "Pick how she was bred." };
  const fee = str(f, "fee", 20);
  const fee_cents = fee ? parseDollars(fee) : null;
  if (fee && fee_cents == null) return { ok: false, message: "The stud fee should be dollars, like 2500." };
  const season = Number(str(f, "season", 4)) || Number((dates[0] ?? today).slice(0, 4));
  const recipient = str(f, "recipient_name", 120) || null;

  // A member's directory stallion (not mine): send a booking request through the stallion side.
  if ((booking === "request" || kind === "d") && stallion_animal_id && !horses.rows.some((h) => h.id === stallion_animal_id)) {
    let r;
    try {
      r = await requestBooking({ stallion: stallion_animal_id, mareAnimal: mareHorse?.id ?? null, mareName: mareHorse?.name ?? mareTyped, mareRegistryId: mareHorse?.registry_ref ?? null,
        method: (method || null) as Method | null, season, note });
    } catch { return { ok: false, message: OFFLINE }; }
    if (!r.ok) return { ok: false, message: r.error };
    if (isUuid(r.id) && dates.length) {
      await updateBreeding(r.id, { bred_dates: dates.sort(), status: "bred" }).catch(() => null);
      await planEvents({ id: r.id, mare_animal_id: mareHorse?.id ?? null, mare_name: mareHorse ? (mareHorse.barn_name?.trim() || mareHorse.name) : mareTyped, bred_dates: dates, due_on: null, status: "bred" }, tz, today).catch(() => null);
    }
    refresh();
    redirect(isUuid(r.id) ? `/breeding/${r.id}?requested=1` : "/breeding?requested=1");
  }

  // A typed mare with no horse of mine on either side: add her to My horses (private) so checks and the due date have a home.
  let mareAnimalId: string | null = mareHorse?.id ?? null;
  if (!mareHorse && !(stallion_animal_id && horses.rows.some((h) => h.id === stallion_animal_id))) {
    let added;
    try { added = await addMareAnimal(mareTyped); } catch { return { ok: false, message: OFFLINE }; }
    if (!added.ok) return { ok: false, message: added.error };
    mareAnimalId = added.id;
  }
  const status: BreedingStatus = dates.length ? "bred" : "booked";
  let r;
  try {
    r = await createBreeding({
      season_year: season >= 1950 && season <= 2100 ? season : Number(today.slice(0, 4)),
      mare_animal_id: mareAnimalId, mare_registry_id: mareHorse?.registry_ref && mareHorse.registry_ref !== "sample" ? mareHorse.registry_ref : null,
      mare_name: mareHorse ? (mareHorse.barn_name?.trim() || mareHorse.name) : mareTyped,
      stallion_animal_id, stallion_registry_id, stallion_name,
      method: (method || null) as Method | null, bred_dates: dates.sort(), status, notes: note,
      fee_cents, recipient_name: recipient,
    });
  } catch { return { ok: false, message: OFFLINE }; }
  if (!r.ok) return { ok: false, message: r.error };
  const id = r.id;
  const lb = lastBred(dates);
  if (mareAnimalId && lb) {
    await addBreedingRecord({ animalId: mareAnimalId, kind: "breeding", on: lb, title: `Bred to ${stallion_name ?? "stallion"}`, tz,
      details: { breeding_id: id, stallion_name, method: method || null, bred_dates: dates } }).catch(() => null);
  }
  await planEvents({ id, mare_animal_id: mareAnimalId, mare_name: mareHorse ? (mareHorse.barn_name?.trim() || mareHorse.name) : mareTyped, bred_dates: dates, due_on: null, status }, tz, today).catch(() => null);
  refresh();
  redirect(`/breeding/${id}?new=1${r.note ? "&w4=1" : ""}`);
}

// ---------- Checks ----------

const RESULT_STATUS: Record<string, BreedingStatus> = { in_foal: "in_foal", twins: "in_foal", open: "open", lost: "lost" };
const RESULT_WORDS: Record<string, string> = { in_foal: "In foal", twins: "Twins found", open: "Not in foal", lost: "Lost the pregnancy" };

/** Pregnancy check or ultrasound. One tap from the timeline (today, result) or the full form (date, day, notes). */
export async function addCheckAction(_: BreedingResult, f: FormData): Promise<BreedingResult> {
  try {
    const tz = await getTz();
    const today = todayIn(tz);
    const id = str(f, "breeding", 40);
    const { b, error } = await mine(id);
    if (!b) return { ok: false, message: error ?? "Not found." };
    // Embryo transfer: the recipient carries the foal, so her checks go on her records.
    const carrier = b.recipient_animal_id ?? b.mare_animal_id;
    if (!carrier) return { ok: false, message: "Checks are kept on the mare's own records. This mare isn't one of your horses." };
    const result = str(f, "result", 20);
    if (!RESULT_STATUS[result]) return { ok: false, message: "Pick the result." };
    const on = str(f, "on", 10) || today;
    if (!isDay(on) || on > plusDays(today, 1)) return { ok: false, message: "Pick the day of the check (today or earlier)." };
    const kindIn = str(f, "kind", 20);
    const kind = kindIn === "ultrasound" ? "ultrasound" : "pregnancy_check";
    const lb = lastBred(b.bred_dates);
    const day = lb ? dayDiff(lb, on) : null;
    const vet = str(f, "vet", 120);
    const notes = str(f, "notes", 1000);
    // The next planned check goes on the calendar when she's in foal.
    const next = lb && RESULT_STATUS[result] === "in_foal" ? checkPlan(lb).filter((c) => c.recordKind !== "vaccine_note").find((c) => c.on > on && c.day - (day ?? 0) > 7) ?? null : null;
    const r = await addBreedingRecord({
      animalId: carrier, kind, on, tz,
      title: `${day != null && day > 0 ? `Day ${day} ` : ""}${kind === "ultrasound" ? "ultrasound" : "pregnancy check"}: ${(RESULT_WORDS[result] ?? "").toLowerCase()}`.replace(/^./, (c) => c.toUpperCase()),
      details: { breeding_id: b.id, result, day, vet: vet || null, findings: notes || null, twins: result === "twins" || undefined },
      nextDueOn: next?.on ?? null,
    });
    if (!r.ok) return { ok: false, message: r.error };
    const status = RESULT_STATUS[result];
    const patch: Partial<Breeding> = { status, checked_on: on };
    if (status === "in_foal" && lb && !b.due_on) patch.due_on = dueFrom(lb).due;
    const u = await updateBreeding(b.id, patch);
    if (!u.ok) return { ok: false, message: `The check is saved, but the status didn't change: ${u.error}` };
    if (status === "in_foal") await planEvents({ ...b, ...patch, status }, tz, today).catch(() => null);
    if (status === "open" || status === "lost") await closeBreedingEvents(b.id, ["due", "foal_watch", "check"]);
    refresh(b.id);
    if (str(f, "back", 20) === "/breeding") redirect(`/breeding?checked=${b.id}`);
    const tail = status === "in_foal"
      ? (next ? ` Next: ${next.label.toLowerCase()} on ${next.on}, on the calendar.` : " Due date and foal watch are on the calendar.")
      : status === "open" ? " She'll likely come back in heat in about 21 days." : "";
    return { ok: true, message: `${RESULT_WORDS[result]}, ${on === today ? "today" : on}.${result === "twins" ? " Call your vet about the twins now: it's easiest to fix early." : ""}${tail}` };
  } catch (e) { if (isRedirect(e)) throw e; return { ok: false, message: OFFLINE }; }
}

const isRedirect = (e: unknown) => typeof e === "object" && e !== null && "digest" in e && String((e as { digest?: string }).digest).startsWith("NEXT_REDIRECT");

/** Add another breeding date (re-bred in the same heat or a later one). */
export async function addBredDateAction(_: BreedingResult, f: FormData): Promise<BreedingResult> {
  try {
    const tz = await getTz();
    const today = todayIn(tz);
    const { b, error } = await mine(str(f, "breeding", 40));
    if (!b) return { ok: false, message: error ?? "Not found." };
    const on = str(f, "on", 10);
    if (!isDay(on) || on > plusDays(today, 1)) return { ok: false, message: "Pick the breeding date (today or earlier)." };
    const dates = [...new Set([...b.bred_dates, on])].sort().slice(-20);
    const status: BreedingStatus = b.status === "booked" || b.status === "open" ? "bred" : b.status;
    const u = await updateBreeding(b.id, { bred_dates: dates, status });
    if (!u.ok) return { ok: false, message: u.error };
    if (b.mare_animal_id) {
      await addBreedingRecord({ animalId: b.mare_animal_id, kind: "breeding", on, tz, title: `Bred to ${b.stallion_name ?? "stallion"}`,
        details: { breeding_id: b.id, stallion_name: b.stallion_name, method: b.method } }).catch(() => null);
    }
    await planEvents({ ...b, bred_dates: dates, status }, tz, today).catch(() => null);
    refresh(b.id);
    return { ok: true, message: `Bred on ${on}. The due date now counts from ${lastBred(dates)}.` };
  } catch { return { ok: false, message: OFFLINE }; }
}

/** Heat cycle (or teasing / follicle check) on a mare. Next heat in about 21 days goes on the calendar. */
export async function addHeatAction(_: BreedingResult, f: FormData): Promise<BreedingResult> {
  try {
    const tz = await getTz();
    const today = todayIn(tz);
    const mareId = str(f, "mare", 40);
    const horses = await myHorses();
    const mare = horses.rows.find((h) => h.id === mareId);
    if (!mare) return { ok: false, message: "Pick one of your mares." };
    const on = str(f, "on", 10) || today;
    if (!isDay(on) || on > plusDays(today, 1)) return { ok: false, message: "Pick the day she came in heat." };
    const follicle = num(f, "follicle_mm", 5, 80);
    if (Number.isNaN(follicle)) return { ok: false, message: "Follicle size is in millimeters, from 5 to 80." };
    const next = nextHeat(on, on);
    const breedingId = str(f, "breeding", 40);
    const r = await addBreedingRecord({ animalId: mare.id, kind: "heat_cycle", on, tz, title: "Heat cycle",
      details: { follicle_mm: follicle, findings: str(f, "notes", 1000) || null, breeding_id: isUuid(breedingId) ? breedingId : undefined }, nextDueOn: next.on });
    if (!r.ok) return { ok: false, message: r.error };
    refresh(isUuid(breedingId) ? breedingId : undefined);
    return { ok: true, message: `Heat logged. Next heat is likely around ${next.on} (${next.from} to ${next.to}); it's on the calendar.` };
  } catch { return { ok: false, message: OFFLINE }; }
}

// ---------- Foaling and foal ----------

export async function recordFoalingAction(_: BreedingResult, f: FormData): Promise<BreedingResult> {
  try {
    const tz = await getTz();
    const today = todayIn(tz);
    const { b, error } = await mine(str(f, "breeding", 40));
    if (!b) return { ok: false, message: error ?? "Not found." };
    const on = str(f, "on", 10) || today;
    if (!isDay(on) || on > plusDays(today, 1)) return { ok: false, message: "Pick the foaling date (today or earlier)." };
    const sexIn = str(f, "sex", 10);
    const sex = (["filly", "colt"].includes(sexIn) ? sexIn : "unknown") as "filly" | "colt" | "unknown";
    const color = str(f, "color", 40) || null;
    const name = str(f, "foal_name", 120);
    const outcome = str(f, "outcome", 20);
    if (outcome === "lost") {
      const u = await updateBreeding(b.id, { status: "lost", foaled_on: on });
      if (!u.ok) return { ok: false, message: u.error };
      if (b.mare_animal_id) await addBreedingRecord({ animalId: b.mare_animal_id, kind: "foaling", on, tz, title: "Foal lost", details: { breeding_id: b.id, outcome: "lost", findings: str(f, "notes", 1000) || null } }).catch(() => null);
      await closeBreedingEvents(b.id, ["due", "foal_watch", "check"]);
      refresh(b.id);
      return { ok: true, message: "Saved. We're sorry. Nothing more will be scheduled for this foal." };
    }
    let foalId: string | null = null;
    if (name) {
      const a = await addFoalAnimal({ name, sex, color, foalYear: Number(on.slice(0, 4)), sire: b.stallion_name, dam: b.mare_name, breed: null });
      if (a.ok) foalId = a.id;
    }
    const u = await updateBreeding(b.id, { status: "foaled", foaled_on: on, foal_sex: sex, foal_color: color, ...(foalId ? { foal_animal_id: foalId } : {}) });
    if (!u.ok) return { ok: false, message: u.error };
    if (b.mare_animal_id) {
      await addBreedingRecord({ animalId: b.mare_animal_id, kind: "foaling", on, tz, title: `Foaled: ${sex === "unknown" ? "foal" : sex}${color ? `, ${color.toLowerCase()}` : ""}`,
        details: { breeding_id: b.id, sex, color, foal_name: name || null, findings: str(f, "notes", 1000) || null } }).catch(() => null);
    }
    await closeBreedingEvents(b.id, ["due", "foal_watch", "check"]);
    // Foal milestones on the calendar (on the foal when it's in My horses, else on the mare).
    const holder = foalId ?? b.mare_animal_id;
    for (const m of foalMilestones(on)) {
      if (m.key === "stand" || m.on < today) continue;
      await addBreedingEvent({ breedingId: b.id, animalId: holder, kind: "milestone", title: `${name || `${b.mare_name ?? "Mare"}'s foal`}: ${m.label}`, on: m.on, tz, recordKind: m.key === "register" ? "foal_registration" : "foal_check" }).catch(() => null);
    }
    refresh(b.id);
    redirect(`/breeding/${b.id}?foaled=1`);
  } catch (e) { if (isRedirect(e)) throw e; return { ok: false, message: OFFLINE }; }
}

/** Foal check, IgG, shots, weaning, registration, or a weight and height for the growth line. */
export async function addFoalMilestoneAction(_: BreedingResult, f: FormData): Promise<BreedingResult> {
  try {
    const tz = await getTz();
    const today = todayIn(tz);
    const { b, error } = await mine(str(f, "breeding", 40));
    if (!b) return { ok: false, message: error ?? "Not found." };
    const holder = b.foal_animal_id ?? b.mare_animal_id;
    if (!holder) return { ok: false, message: "Foal records are kept on the foal or the mare. Add one of them to My horses first." };
    const milestone = str(f, "milestone", 20);
    const LABEL: Record<string, string> = { igg: "IgG test", vet: "Foal vet check", shots: "First shots", wean: "Weaned", register: "Registered", growth: "Weight and height", check: "Foal check" };
    if (!LABEL[milestone]) return { ok: false, message: "Pick what happened." };
    const on = str(f, "on", 10) || today;
    if (!isDay(on) || on > plusDays(today, 1)) return { ok: false, message: "Pick the day (today or earlier)." };
    const igg = num(f, "igg", 0, 5000);
    const weight = num(f, "weight_lb", 20, 2500);
    const height = num(f, "height_hands", 6, 19);
    if ([igg, weight, height].some((v) => Number.isNaN(v))) return { ok: false, message: "Check the numbers: IgG in mg/dL, weight in pounds, height in hands (like 12.2)." };
    if (milestone === "growth" && weight == null && height == null) return { ok: false, message: "Add a weight or a height." };
    if (milestone === "igg" && igg == null) return { ok: false, message: "Add the IgG result in mg/dL." };
    const r = await addBreedingRecord({ animalId: holder, kind: milestone === "register" ? "foal_registration" : "foal_check", on, tz, title: LABEL[milestone],
      details: { breeding_id: b.id, milestone, igg_mg_dl: igg, weight_lb: weight, height_hands: height, registry: str(f, "registry", 60) || null, findings: str(f, "notes", 1000) || null } });
    if (!r.ok) return { ok: false, message: r.error };
    refresh(b.id);
    return { ok: true, message: `${LABEL[milestone]} saved.` };
  } catch { return { ok: false, message: OFFLINE }; }
}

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
    const vol = num(f, "volume_ml", 0, 500);
    const temp = num(f, "arrival_temp_f", -320, 120);
    if ([motility, conc, vol, temp].some((v) => Number.isNaN(v))) return { ok: false, message: "Check the numbers: motility 0 to 100%, concentration in million per mL, volume in mL, temperature in °F." };
    const kind = b.method === "frozen" ? "frozen" : "fresh_cooled";
    const q = step === "arrived" ? semenQuality({ kind, motilityPct: motility, concentrationMPerMl: conc, volumeMl: vol, arrivalTempF: temp }) : null;
    const r = await addBreedingRecord({
      animalId: holder, kind: step === "arrived" ? "semen_shipment" : "semen_order", on, tz,
      title: step === "arrived" ? "Semen arrived" : "Semen ordered",
      details: { breeding_id: b.id, side: "mare", carrier: str(f, "carrier", 80) || null, tracking: str(f, "tracking", 80) || null, doses: num(f, "doses", 0, 50),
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
    const vol = num(f, "volume_ml", 0, 500);
    const doses = num(f, "doses", 0, 100);
    if ([motility, conc, vol, doses].some((v) => Number.isNaN(v))) return { ok: false, message: "Check the numbers: motility 0 to 100%, concentration in million per mL, volume in mL." };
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

// ---------- Look-ups for the pickers ----------

export type StallionHit = { ref: string; name: string; line: string; source: "directory" | "registry" };

/** Stallion picker: members' stallions standing at stud, then registry horses by name. */
export async function findStallionsAction(q: string): Promise<{ hits: StallionHit[]; problem: string | null }> {
  const s = String(q ?? "").trim().slice(0, 80);
  if (s.length < 2) return { hits: [], problem: null };
  // Members' stallions first, then every sire we hold records for (the big results/pedigree index), then the pedigree registry.
  const [dir, ent, reg] = await Promise.all([stallionDirectory(s, 6), searchEntities(s, "stallion", 12), registrySearch(s)]);
  const seen = new Set(dir.rows.map((d) => d.name.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim()));
  const key = (n: string) => n.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
  const hits: StallionHit[] = dir.rows.map((d) => ({ ref: `d:${d.animal_id}`, name: d.name, source: "directory" as const,
    line: [d.station_name ?? "Member's stallion", d.state, d.fee_cents != null ? `fee ${money(d.fee_cents)}${d.fee_year ? ` (${d.fee_year})` : ""}` : null].filter(Boolean).join(" · ") }));
  for (const e of ent.rows) {
    if (e.kind === "person" || seen.has(key(e.name))) continue;
    seen.add(key(e.name));
    hits.push({ ref: `e:${e.slug}`, name: e.name, source: "registry", line: e.detail ?? "Horse records" });
  }
  for (const r of reg.rows) {
    if (seen.has(key(r.name))) continue;
    seen.add(key(r.name));
    hits.push({ ref: `r:${r.horse_id}`, name: r.name, source: "registry",
      line: [r.breed, r.color, r.foaled ? `foaled ${r.foaled}` : null, "registry record"].filter(Boolean).join(" · ").toLowerCase().replace(/^./, (c) => c.toUpperCase()) });
  }
  return { hits, problem: reg.problem && ent.state !== "ok" ? reg.problem : null };
}

export type HorsePick = { ref: string; name: string; line: string };

/** Planner picker: registry horses by name (my own horses come with the page). */
export async function findHorsesAction(q: string): Promise<{ hits: HorsePick[]; problem: string | null }> {
  const reg = await registrySearch(String(q ?? "").slice(0, 80));
  return {
    hits: reg.rows.map((r) => ({ ref: `r:${r.horse_id}`, name: r.name,
      line: [r.breed, r.sex, r.color, r.foaled ? `foaled ${r.foaled}` : null].filter(Boolean).join(" · ").toLowerCase().replace(/^./, (c) => c.toUpperCase()) })),
    problem: reg.problem,
  };
}

/** Breeding form: any horse we hold records for, by name (the mare need not be mine). */
export async function findAnyHorseAction(q: string): Promise<{ hits: HorsePick[]; problem: string | null }> {
  const term = String(q ?? "").slice(0, 80);
  const [reg, ent] = await Promise.all([registrySearch(term), searchEntities(term.trim(), "all", 12)]);
  const key = (n: string) => n.toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();
  const seen = new Set<string>();
  const hits: HorsePick[] = [];
  for (const e of ent.rows) {
    if (e.kind === "person" || seen.has(key(e.name))) continue;
    seen.add(key(e.name));
    hits.push({ ref: `e:${e.slug}`, name: e.name, line: e.detail ?? "Horse records" });
  }
  for (const r of reg.rows) {
    if (seen.has(key(r.name))) continue;
    seen.add(key(r.name));
    hits.push({ ref: `r:${r.horse_id}`, name: r.name,
      line: [r.breed, r.sex, r.color, r.foaled ? `foaled ${r.foaled}` : null].filter(Boolean).join(" · ").toLowerCase().replace(/^./, (c) => c.toUpperCase()) });
  }
  return { hits, problem: hits.length ? null : reg.problem };
}

// ---------- Foal watch ----------

/** One sign (or a few) from the watch screen: saves a foal_watch_sign care record on the mare carrying the foal. */
export async function logSignsAction(_: BreedingResult, f: FormData): Promise<BreedingResult> {
  try {
    const tz = await getTz();
    const today = todayIn(tz);
    const { b, error } = await mine(str(f, "breeding", 40));
    if (!b) return { ok: false, message: error ?? "Not found." };
    const carrier = b.recipient_animal_id ?? b.mare_animal_id;
    if (!carrier) return { ok: false, message: "Signs are kept on the mare's own records. This mare isn't one of your horses." };
    const quick = str(f, "quick", 20);
    const s: Signs = {};
    if (quick === "udder") s.udder = "full";
    else if (quick === "waxed") s.waxed = true;
    else if (quick === "milk") s.milk = "dripping";
    else if (quick === "restless") s.restless = true;
    else if (quick && quick !== "nothing") return { ok: false, message: "Pick a sign." };
    if (!quick) {
      const u = str(f, "udder", 20);
      if (u && !["none", "filling", "full", "tight_shiny"].includes(u)) return { ok: false, message: "Pick how her udder looks." };
      const m = str(f, "milk", 20);
      if (m && !["none", "dripping", "streaming"].includes(m)) return { ok: false, message: "Pick how the milk looks." };
      s.udder = (u || null) as Signs["udder"]; s.milk = (m || null) as Signs["milk"];
      s.waxed = f.get("waxed") === "on"; s.relaxed = f.get("relaxed") === "on"; s.restless = f.get("restless") === "on";
      const ca = typedNumber(str(f, "calcium_ppm", 10), 0, 2000), ph = typedNumber(str(f, "ph", 10), 5, 8.5), t = typedNumber(str(f, "temp_f", 10), 90, 108);
      if (Number.isNaN(ca)) return { ok: false, message: "Calcium (or the hardness strip) should be a number of ppm, like 300." };
      if (Number.isNaN(ph)) return { ok: false, message: "Milk pH should be a number between 5 and 8.5, like 6.4." };
      if (Number.isNaN(t)) return { ok: false, message: "Temperature should be in °F, like 100.5." };
      s.calcium_ppm = ca; s.ph = ph; s.temp_f = t;
      s.note = str(f, "note", 500) || null;
      if (!hasAnySign(s)) return { ok: false, message: "Pick at least one sign, or use Nothing new." };
    }
    const r = await addBreedingRecord({
      animalId: carrier, kind: "foal_watch_sign", on: today, tz,
      title: `Foal watch: ${signWords(s).replace(/^./, (c) => c.toLowerCase())}`.slice(0, 200),
      details: { breeding_id: b.id, ...Object.fromEntries(Object.entries(s).filter(([, v]) => v !== null && v !== false)) },
    });
    if (!r.ok) return { ok: false, message: r.error };
    refresh(b.id);
    revalidatePath("/breeding/watch");
    return { ok: true, message: `${signWords(s)}. Logged just now.` };
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e) throw e;
    return { ok: false, message: OFFLINE };
  }
}

/** Night checks: how often she's looked at, and an optional link to the member's own barn camera. */
export async function nightSettingsAction(_: BreedingResult, f: FormData): Promise<BreedingResult> {
  try {
    const tz = await getTz();
    const today = todayIn(tz);
    const { b, error } = await mine(str(f, "breeding", 40));
    if (!b) return { ok: false, message: error ?? "Not found." };
    const carrier = b.recipient_animal_id ?? b.mare_animal_id;
    if (!carrier) return { ok: false, message: "Signs are kept on the mare's own records. This mare isn't one of your horses." };
    const every = Number(str(f, "every", 3));
    if (!isCheckHours(every)) return { ok: false, message: "Pick how often to check: every 1, 2 or 3 hours." };
    const cam = cleanCameraUrl(str(f, "camera_url", 600));
    if (cam === undefined) return { ok: false, message: "The camera link should start with https://" };
    const r = await addBreedingRecord({
      animalId: carrier, kind: "foal_watch_sign", on: today, tz, title: `Night checks: every ${every} hour${every === 1 ? "" : "s"}`,
      details: { breeding_id: b.id, setup: true, check_every_hours: every, camera_url: cam },
    });
    if (!r.ok) return { ok: false, message: r.error };
    refresh(b.id);
    revalidatePath("/breeding/watch");
    return { ok: true, message: `Checking every ${every} hour${every === 1 ? "" : "s"}.` };
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e) throw e;
    return { ok: false, message: OFFLINE };
  }
}
