"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { todayIn } from "@/lib/care-dates";
import { getTz } from "@core/config/tz";
import { breedingRules } from "@/lib/breeding/settings";
import { foalMilestones, isDay, plusDays } from "@/lib/breeding/dates";
import { cleanCameraUrl, isCheckHours, signWords, typedNumber, hasAnySign, type Signs } from "@/lib/breeding/foal-watch";
import { addBreedingEvent, addBreedingRecord, closeBreedingEvents, isUuid, updateBreeding } from "@/lib/data/breeding";
import { keepFoal } from "@features/breeding-stallions/server";
import { OFFLINE, isRedirect, mine, num, refresh, str, type BreedingResult } from "./actions-shared";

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
    // The foaling is saved first, so a second try after a lost signal can't add the foal twice.
    const u = await updateBreeding(b.id, { status: "foaled", foaled_on: on, foal_sex: sex, foal_color: color });
    if (!u.ok) return { ok: false, message: u.error };
    let foalId = b.foal_animal_id;
    const picked = str(f, "foal", 40), existing = isUuid(picked) ? picked : null;
    if (!foalId && (existing || name)) {
      const kept = await keepFoal(b, { existing, name, sex, color, year: Number(on.slice(0, 4)) });
      if (kept.ok && (await updateBreeding(b.id, { foal_animal_id: kept.id })).ok) foalId = kept.id;
    }
    if (b.mare_animal_id) {
      await addBreedingRecord({ animalId: b.mare_animal_id, kind: "foaling", on, tz, title: `Foaled: ${sex === "unknown" ? "foal" : sex}${color ? `, ${color.toLowerCase()}` : ""}`,
        details: { breeding_id: b.id, sex, color, foal_name: name || null, findings: str(f, "notes", 1000) || null } }).catch(() => null);
    }
    await closeBreedingEvents(b.id, ["due", "foal_watch", "check"]);
    // Foal milestones on the calendar (on the foal when it's in My horses, else on the mare).
    const holder = foalId ?? b.mare_animal_id;
    for (const m of foalMilestones(on, await breedingRules())) {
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
