"use server";
import { redirect } from "next/navigation";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { breedingRules } from "@/lib/breeding/settings";
import { averageCycle, checkPlan, dayDiff, dueFrom, isDay, lastBred, nextHeat, plusDays } from "@/lib/breeding/dates";
import { addBreedingRecord, addMareAnimal, closeBreedingEvents, createBreeding, isMareLike, isMethod, isUuid, listBreedingRecords, myHorses, parseDollars, planEvents, requestBooking, updateBreeding, type Breeding, type BreedingStatus, type Method } from "@/lib/data/breeding";
import { loadMyStallions } from "@features/breeding-stallions/server";
import { OFFLINE, isRedirect, mine, num, refresh, str, type BreedingResult } from "./actions-shared";

// Every write from the breeding screens. Each returns a plain-words result the form shows (and reads out).
export type { BreedingResult };

// ---------- Track a breeding ----------

/** /breeding/new: mare, stallion (mine, directory, registry or typed), method and dates. Goes to the new timeline. */
export async function createBreedingAction(_: BreedingResult, f: FormData): Promise<BreedingResult> {
  const tz = await getTz();
  const today = todayIn(tz);
  const horses = await myHorses();
  const mareId = str(f, "mare", 40);
  const mareTyped = str(f, "mare_name", 120);
  const sameName = (h: { name: string; barn_name: string | null }) => [h.name, h.barn_name].some((n) => n?.trim().toLowerCase() === mareTyped.toLowerCase());
  // A typed name that is already one of my mares is that mare, so a second try can't add her twice.
  const mareHorse = horses.rows.find((h) => h.id === mareId) ?? (mareTyped ? horses.rows.find((h) => isMareLike(h) && sameName(h)) : null) ?? null;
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

  // Stallions I own, manage or stand: a booking I add myself, never a request.
  const works = Boolean(stallion_animal_id) && (await loadMyStallions()).rows.some((h) => h.id === stallion_animal_id);

  // A typed mare with no stallion of mine: add her to My horses (private) so checks and the due date have a home.
  let mareAnimalId: string | null = mareHorse?.id ?? null;
  if (!mareHorse && !works) {
    let added;
    try { added = await addMareAnimal(mareTyped); } catch { return { ok: false, message: OFFLINE }; }
    if (!added.ok) return { ok: false, message: added.error };
    mareAnimalId = added.id;
  }

  // A member's directory stallion (not mine): send a booking request through the stallion side.
  if ((booking === "request" || kind === "d") && stallion_animal_id && !works) {
    let r;
    try {
      r = await requestBooking({ stallion: stallion_animal_id, mareAnimal: mareAnimalId, mareName: mareHorse?.name ?? mareTyped, mareRegistryId: mareHorse?.registry_ref ?? null,
        method: (method || null) as Method | null, season, note });
    } catch { return { ok: false, message: OFFLINE }; }
    if (!r.ok) return { ok: false, message: r.error };
    if (isUuid(r.id) && dates.length) {
      await updateBreeding(r.id, { bred_dates: dates.sort(), status: "bred" }).catch(() => null);
      await planEvents({ id: r.id, mare_animal_id: mareAnimalId, mare_name: mareHorse ? (mareHorse.barn_name?.trim() || mareHorse.name) : mareTyped, bred_dates: dates, due_on: null, status: "bred" }, tz, today).catch(() => null);
    }
    refresh();
    redirect(isUuid(r.id) ? `/breeding/${r.id}?requested=1` : "/breeding?requested=1");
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
    const rules = await breedingRules();
    const lb = lastBred(b.bred_dates);
    const day = lb ? dayDiff(lb, on) : null;
    const vet = str(f, "vet", 120);
    const notes = str(f, "notes", 1000);
    // The next planned check goes on the calendar when she's in foal.
    const next = lb && RESULT_STATUS[result] === "in_foal" ? checkPlan(lb, rules).filter((c) => c.recordKind !== "vaccine_note").find((c) => c.on > on && c.day - (day ?? 0) > 7) ?? null : null;
    const r = await addBreedingRecord({
      animalId: carrier, kind, on, tz,
      title: `${day != null && day > 0 ? `Day ${day} ` : ""}${kind === "ultrasound" ? "ultrasound" : "pregnancy check"}: ${(RESULT_WORDS[result] ?? "").toLowerCase()}`.replace(/^./, (c) => c.toUpperCase()),
      details: { breeding_id: b.id, result, day, vet: vet || null, findings: notes || null, twins: result === "twins" || undefined },
      nextDueOn: next?.on ?? null,
    });
    if (!r.ok) return { ok: false, message: r.error };
    const status = RESULT_STATUS[result];
    const patch: Partial<Breeding> = { status, checked_on: on };
    if (status === "in_foal" && lb && !b.due_on) patch.due_on = dueFrom(lb, rules).due;
    const u = await updateBreeding(b.id, patch);
    if (!u.ok) return { ok: false, message: `The check is saved, but the status didn't change: ${u.error}` };
    if (status === "in_foal") await planEvents({ ...b, ...patch, status }, tz, today).catch(() => null);
    if (status === "open" || status === "lost") await closeBreedingEvents(b.id, ["due", "foal_watch", "check"]);
    refresh(b.id);
    if (str(f, "back", 20) === "/breeding") redirect(`/breeding?checked=${b.id}`);
    const tail = status === "in_foal"
      ? (next ? ` Next: ${next.label.toLowerCase()} on ${next.on}, on the calendar.` : " Due date and foal watch are on the calendar.")
      : status === "open" ? ` She'll likely come back in heat in about ${rules.cycleDays} days.` : "";
    return { ok: true, message: `${RESULT_WORDS[result]}, ${on === today ? "today" : on}.${result === "twins" ? " Call your vet about the twins now: it's easiest to fix early." : ""}${tail}` };
  } catch (e) { if (isRedirect(e)) throw e; return { ok: false, message: OFFLINE }; }
}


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

/** Heat cycle (or teasing / follicle check) on a mare. The next heat, from her own cycle when she has one, goes on the calendar. */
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
    const [rules, past] = await Promise.all([breedingRules(), listBreedingRecords([mare.id])]);
    const own = averageCycle([...past.rows.filter((r) => r.kind === "heat_cycle").map((r) => r.occurred_on), on]);
    const next = nextHeat(on, on, own ?? rules.cycleDays);
    const breedingId = str(f, "breeding", 40);
    const r = await addBreedingRecord({ animalId: mare.id, kind: "heat_cycle", on, tz, title: "Heat cycle",
      details: { follicle_mm: follicle, findings: str(f, "notes", 1000) || null, breeding_id: isUuid(breedingId) ? breedingId : undefined }, nextDueOn: next.on });
    if (!r.ok) return { ok: false, message: r.error };
    refresh(isUuid(breedingId) ? breedingId : undefined);
    return { ok: true, message: `Heat logged. Next heat is likely around ${next.on} (${next.from} to ${next.to})${own ? `, from her own ${own}-day cycle` : ""}; it's on the calendar.` };
  } catch { return { ok: false, message: OFFLINE }; }
}
