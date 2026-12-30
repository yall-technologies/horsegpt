"use server";
import { revalidatePath } from "next/cache";
import { addDays, isYmd, todayIn } from "@/lib/care-dates";
import { getHorse, callName } from "@/lib/data/care";
import { isAdminNow } from "@features/admin-support/server";
import { addAlert, addFootLog, addLaminitisCheck, addReading, deleteAlert, deleteReading } from "@/lib/data/health";
import { countySpot, healthLists } from "@features/horse-health/server";
import { isState } from "@core/config/states";
import { getTz } from "@core/config/tz";
import { WHY_WORDS, rangeIn, readNumber } from "@/lib/read-number";
import { lbToKg } from "@/lib/units";
import { checkVital, readEntered, VITALS, ageGroupFor, callVetNow, examFlags, type VitalKey } from "@/lib/vitals";
import { laminitisCheck, savedWords, obelFor, FEET_CALM, feetLeftOut, footFlags, FEET, type FootLog } from "@/lib/laminitis";

// Writes for the health tools. Each returns plain words the screen shows (and reads out).
export type ActionResult = { ok: boolean; message: string; id?: string } | null;

const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const numOrUndef = (f: FormData, k: string) => { const s = str(f, k, 12).replace(",", "."); if (!s) return undefined; const n = Number(s); return Number.isFinite(n) ? n : NaN; };
const isUuid = (s: string) => /^[0-9a-f-]{36}$/i.test(s);
const OFFLINE = "No signal, or the server didn't answer. Nothing was saved: try again.";
const refresh = (horse?: string) => { if (horse) revalidatePath(`/care/${horse}`); revalidatePath("/calendar"); revalidatePath("/today"); revalidatePath("/health/alerts"); };

// ---------------------------------------------------------------- vitals and weight
export async function saveVitalsAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  try {
    const tz = await getTz();
    const today = todayIn(tz);
    const horseId = str(f, "horse", 40);
    const horse = isUuid(horseId) ? await getHorse(horseId) : null;
    if (!horse) return { ok: false, message: "That horse isn't on your list." };
    const date = str(f, "date", 10) || today;
    if (!isYmd(date) || date > addDays(today, 1)) return { ok: false, message: "Pick the day you took the reading. It can't be in the future." };
    const weight = readNumber(str(f, "weight", 20), str(f, "weightUnit", 2) === "kg" ? rangeIn(VITALS.weight, lbToKg) : VITALS.weight);
    if (!weight.ok && weight.why !== "empty") return { ok: false, message: WHY_WORDS[weight.why] };
    const nums = { temp: numOrUndef(f, "temp"), pulse: numOrUndef(f, "pulse"), resp: numOrUndef(f, "resp"), weight: weight.ok ? weight.value : undefined, bcs: numOrUndef(f, "bcs") };
    if (Object.values(nums).some((n) => Number.isNaN(n))) return { ok: false, message: "Use numbers only, like 100.4 or 36." };
    const exam = {
      gut: { ul: str(f, "gut_ul", 10), ur: str(f, "gut_ur", 10), ll: str(f, "gut_ll", 10), lr: str(f, "gut_lr", 10) },
      dp: { lf: str(f, "dp_lf", 10), rf: str(f, "dp_rf", 10), lh: str(f, "dp_lh", 10), rh: str(f, "dp_rh", 10) },
      gums: str(f, "gums", 12), crt: numOrUndef(f, "crt"), skin: numOrUndef(f, "skin"), manure: str(f, "manure", 10), eating: str(f, "eating", 10),
      water: str(f, "water", 10), attitude: str(f, "attitude", 12),
    };
    const ageGroup = ageGroupFor(horse.foalYear, Number(today.slice(0, 4)), str(f, "age", 10));
    const read = readEntered({
      ...nums, exam, ageGroup, tempUnit: str(f, "tempUnit", 1) === "C" ? "C" : "F", weightUnit: str(f, "weightUnit", 2) === "kg" ? "kg" : "lb", note: str(f, "note", 300) || undefined,
    });
    if (!read.ok) return { ok: false, message: read.error };
    const saved = await addReading(horse.id, date, read.details);
    if (!saved.ok) return { ok: false, message: saved.error };
    refresh(horse.id);
    // Tell them right away if a number is outside the usual range for this horse's age.
    const d = read.details, ranges = (await healthLists()).vitals;
    const flags = ([["temp", d.temp_f], ["pulse", d.pulse], ["resp", d.resp], ["bcs", d.bcs]] as [VitalKey, number | undefined][])
      .flatMap(([k, v]) => { if (v == null) return []; const c = checkVital(k, v, ageGroup, ranges); return c.status === "normal" ? [] : [`${VITALS[k].label} ${v}: ${c.words}`]; });
    const now = callVetNow({ age: ageGroup, temp: d.temp_f, pulse: d.pulse, resp: d.resp, exam: d.exam, ranges });
    const examLines = examFlags(d.exam).map((x) => x.text);
    const lines = now.level === "ok" ? flags : [`${now.title}. ${now.reasons.join(" ")}`];
    return { ok: true, id: saved.id, message: `Saved for ${callName(horse)}. ${(lines.length ? lines : examLines).join(" ") || "Everything you entered is in the usual range."}` };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function deleteVitalsAction(id: string, horseId: string): Promise<ActionResult> {
  try {
    const r = await deleteReading(id);
    if (!r.ok) return { ok: false, message: r.error };
    refresh(horseId);
    return { ok: true, message: "Removed that reading." };
  } catch { return { ok: false, message: OFFLINE }; }
}

// ---------------------------------------------------------------- outbreak alerts (admins)
export async function addAlertAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  try {
    if (!(await isAdminNow())) return { ok: false, message: "Only admins can add alerts." };
    const today = todayIn(await getTz());
    const disease = str(f, "disease", 80), title = str(f, "title", 200), sourceName = str(f, "source", 120), url = str(f, "url", 500);
    const state = str(f, "state", 2).toUpperCase(), date = str(f, "date", 10) || today;
    if (disease.length < 2) return { ok: false, message: "Name the disease, for example \"Strangles\"." };
    if (!isState(state)) return { ok: false, message: "Pick a state." };
    if (title.length < 2) return { ok: false, message: "Add a short headline." };
    if (sourceName.length < 2) return { ok: false, message: "Say who reported it, for example the state veterinarian." };
    if (!/^https:\/\/[^\s]+$/.test(url)) return { ok: false, message: "Paste the web link of the report. It must start with https://." };
    if (!isYmd(date) || date > today) return { ok: false, message: "Pick the day it was reported." };
    const county = str(f, "county", 80) || null, spot = await countySpot(county, state);
    const r = await addAlert({ disease, state, county, reportedOn: date, title, sourceName, sourceUrl: url, ...spot });
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, id: r.id, message: `Added: ${title}.${county && !spot ? " We couldn't find that county on the map, so nobody sees how far away it is. Check the spelling." : ""}` };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function deleteAlertAction(id: string): Promise<ActionResult> {
  try {
    if (!(await isAdminNow())) return { ok: false, message: "Only admins can remove alerts." };
    const r = await deleteAlert(id);
    if (!r.ok) return { ok: false, message: r.error };
    refresh();
    return { ok: true, message: "Alert removed." };
  } catch { return { ok: false, message: OFFLINE }; }
}

// ---------------------------------------------------------------- laminitis checks and foot logs
export async function saveLaminitisCheckAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  try {
    const tz = await getTz();
    const today = todayIn(tz);
    const horseId = str(f, "horse", 40);
    const horse = isUuid(horseId) ? await getHorse(horseId) : null;
    if (!horse) return { ok: false, message: "Pick the horse this check is for." };
    const date = str(f, "date", 10) || today;
    if (!isYmd(date) || date > addDays(today, 1)) return { ok: false, message: "Pick the day of the check. It can't be in the future." };
    const ids = (k: string) => f.getAll(k).map(String).filter((x) => /^[a-z]{2,12}$/.test(x)).slice(0, 40);
    const signs = ids("sign"), risks = ids("risk");
    const obelN = Number(str(f, "obel", 1));
    const r = laminitisCheck(signs, risks, obelFor(obelN) ? obelN : 0); // the result is worked out again here, never trusted from the form
    const tested = str(f, "tested", 10);
    if (tested && (!isYmd(tested) || tested > today)) return { ok: false, message: "The blood test day can't be in the future." };
    const saved = await addLaminitisCheck(horse.id, date, {
      signs, risks, level: r.level, score: r.score, ...(obelFor(obelN) ? { obel: obelN } : {}), ...(tested ? { endocrine_tested_on: tested } : {}), ...(str(f, "note", 300) ? { note: str(f, "note", 300) } : {}),
    });
    if (!saved.ok) return { ok: false, message: saved.error };
    refresh(horse.id);
    return { ok: true, id: saved.id, message: savedWords(callName(horse), r) };
  } catch { return { ok: false, message: OFFLINE }; }
}

export async function saveFootLogAction(_: ActionResult, f: FormData): Promise<ActionResult> {
  try {
    const tz = await getTz();
    const today = todayIn(tz);
    const horseId = str(f, "horse", 40);
    const horse = isUuid(horseId) ? await getHorse(horseId) : null;
    if (!horse) return { ok: false, message: "Pick the horse first." };
    const date = str(f, "date", 10) || today;
    if (!isYmd(date) || date > addDays(today, 1)) return { ok: false, message: "Pick the day of the check. It can't be in the future." };
    const feet: FootLog = {};
    for (const ft of FEET) {
      const pulse = str(f, `pulse_${ft.key}`, 10), heat = str(f, `heat_${ft.key}`, 10);
      const p = (["normal", "strong", "bounding"] as const).find((x) => x === pulse), h = (["normal", "warm", "hot"] as const).find((x) => x === heat);
      if (p || h) feet[ft.key] = { pulse: p, heat: h };
    }
    if (!Object.keys(feet).length) return { ok: false, message: "Fill in at least one foot." };
    const saved = await addFootLog(horse.id, date, feet, str(f, "note", 300) || null);
    if (!saved.ok) return { ok: false, message: saved.error };
    refresh(horse.id);
    const fl = footFlags(feet).map((x) => x.text).join(" "), left = feetLeftOut(feet);
    return { ok: true, id: saved.id, message: `Saved for ${callName(horse)}. ${fl || FEET_CALM}${left.length ? ` Not fully checked: ${left.join(", ")}.` : ""}` };
  } catch { return { ok: false, message: OFFLINE }; }
}
