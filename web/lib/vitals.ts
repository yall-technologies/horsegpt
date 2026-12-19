import { need } from "../src/core/data/need.ts";
// Vital signs and weight: what is normal for a resting adult horse, and how to chart readings over time.
// Pure, so it runs on the server, in the browser and in unit tests.
//
// The ranges below are the commonly taught resting values for an adult horse (not a foal, not a pony under a
// year, not a horse that just worked). They are a guide for noticing change, not a diagnosis. Horses differ:
// the best number to watch is your own horse's usual number. The wording is ours; read more at the sources.

export type VitalKey = "temp" | "pulse" | "resp" | "weight" | "bcs";

export const VITAL_SOURCES: { label: string; href: string }[] = [
  { label: "Penn State Extension: how to take your horse's vital signs", href: "https://extension.psu.edu/how-to-take-your-horses-vital-signs" },
  { label: "University of Minnesota Extension: know your horse's normal", href: "https://extension.umn.edu/horse-health/basic-first-aid-your-horse-and-preparing-emergencies" },
  { label: "eXtension Horses: temperature, pulse and respiration in a horse", href: "https://horses.extension.org/temperature-pulse-and-respiration-in-a-horse/" },
];

/** Every number in this file and where it came from. status says what we actually opened and read. */
export const VITAL_NUMBER_SOURCES: { supports: string; label: string; href: string; status: string }[] = [
  { supports: "Adult temperature 99 to 101.5 F, pulse 28 to 44, capillary refill 1 to 2 s, gums pink and wet, skin pinch about 1.5 s and over 4 s means dehydrated",
    label: "Penn State Extension: how to take your horse's vital signs", href: "https://extension.psu.edu/how-to-take-your-horses-vital-signs", status: "checked 2026-12-16" },
  { supports: "Adult breathing 8 to 16 a minute; newborn foal pulse 80 to 120; older foal 60 to 80; yearling 40 to 60",
    label: "Texas A&M AgriLife: understanding vital life signs in horses", href: "https://texashelp.tamu.edu/wp-content/uploads/2016/02/understanding-vital-life-signs-in-horses.pdf", status: "checked 2026-12-16" },
  { supports: "Foal under 1 month temperature 100 to 102 F, below 98 F call the vet; newborn breathing 60 to 80, older foals 20 to 40; capillary refill about 2 s",
    label: "eXtension Horses: equine vital signs", href: "https://horses.extension.org/temperature-pulse-and-respiration-in-a-horse/", status: "checked 2026-12-16" },
  { supports: "Foal pulse 60 to 120 under 1 week and 40 to 60 from 1 week to 6 months; call the vet for adult pulse over 50, breathing over 30, capillary refill over 3 s; gums pale or white mean blood loss, gray, purple or dark blue mean shock",
    label: "University of Minnesota Extension: know your horse's normal", href: "https://extension.umn.edu/horse-health/basic-first-aid-your-horse-and-preparing-emergencies", status: "checked 2026-12-16" },
  { supports: "Newborn temperature 99.5 to 102.1 F; skin pinch snaps back in 1 to 2 s; prolonged silence of gut sounds is abnormal",
    label: "The Horse: normal vital signs", href: "https://thehorse.com/tools/normal-vital-signs/", status: "checked 2026-12-16 (trade magazine; adult numbers match the extension pages)" },
  { supports: "Persistent heart rate above 60 is a colic warning sign; silent gut sounds are bad; dark, bright red or purple gums are a concern; capillary refill over 2 s suggests dehydration",
    label: "Penn Vet New Bolton Center: colic, what you can do", href: "https://www.vet.upenn.edu/new-bolton-center/clinical-services/emergency-critical-care/colic-what-you-can-do/", status: "checked 2026-12-16" },
  { supports: "Rectal temperature 103 to 106 F suggests heat exhaustion, 106 to 110 F heat stroke",
    label: "University of Florida IFAS: first aid for horse owners (VM275)", href: "https://ask.ifas.ufl.edu/publication/VM275", status: "checked 2026-12-16" },
  { supports: "Fever is a temperature above 101.5 F when watching for EHV-1; temperature twice a day for exposed horses",
    label: "AAEP: EHV-1 and EHV-4 guidelines", href: "https://aaep.org/wp-content/uploads/2021/02/Equine-Herpesvirus-EHV-1-and-EHV-4-Guidelines-final.pdf", status: "checked 2026-12-16" },
  { supports: "Body score 4 to 6 ideal, 7 to 9 overweight to obese, 3 or lower thin; a drop from 5 or 6 to 4 may need weight added",
    label: "University of Minnesota Extension: caring for the overweight and underweight horse", href: "https://extension.umn.edu/horse-health/caring-underweight-horse", status: "checked 2026-12-16" },
  { supports: "A planned diet causes up to about 1% of body weight loss a week, so a change bigger than about 4% in 30 days is more than a diet explains (our arithmetic: 1% x 4 weeks)",
    label: "Utah State University Extension: improving health in overweight equines", href: "https://extension.usu.edu/equine/research/improving-health-in-overweight-equines.pdf", status: "checked 2026-12-16; the 4% alert line is DERIVED, no source states a 30-day line" },
  { supports: "Personal usual band = mean plus or minus 2 standard deviations (the usual 95% reference interval for a normal spread). Our rule; the 5-reading minimum and the minimum spreads are ours.",
    label: "ASVCP guidelines for reference intervals in veterinary species (Friedrichs 2012)", href: "https://doi.org/10.1111/vcp.12006", status: "could not open: not fetched this session; UNKNOWN until checked" },
  { supports: "Yearling temperature and breathing: no separate range found, so the adult range is used and marked",
    label: "(none found)", href: "https://extension.psu.edu/how-to-take-your-horses-vital-signs", status: "UNKNOWN: unverified for yearlings" },
  { supports: "Low-side urgent lines for adults (temp 97 F, pulse 20, breathing 4) and the temperature-rising trend rule are our own, kept from the earlier version",
    label: "(none found)", href: "https://aaep.org/horse-owners/", status: "UNKNOWN: unverified" },
];

export type AgeGroup = "newborn" | "foal" | "yearling" | "adult";
export const AGE_GROUPS: { key: AgeGroup; label: string; words: string }[] = [
  { key: "newborn", label: "Newborn foal", words: "under about 1 week" },
  { key: "foal", label: "Foal", words: "1 week to 12 months" },
  { key: "yearling", label: "Yearling", words: "1 to 2 years old" },
  { key: "adult", label: "Adult", words: "2 years and older" },
];
const isAgeGroup = (v: unknown): v is AgeGroup => v === "newborn" || v === "foal" || v === "yearling" || v === "adult";

/** Age group from the horse's foal year (the record only holds the year). Born this year = foal, last year = yearling, older = adult.
 *  A newborn can't be told from the year alone, so the form lets the person pick it. A missing year means adult. */
export function ageGroupFor(foalYear: number | null | undefined, thisYear: number, pick?: unknown): AgeGroup {
  if (isAgeGroup(pick)) return pick;
  if (foalYear == null || !Number.isFinite(foalYear)) return "adult";
  const age = thisYear - foalYear;
  return age <= 0 ? "foal" : age === 1 ? "yearling" : "adult";
}

export type Spec = {
  label: string; short: string; unit: string; low: number | null; high: number | null; min: number; max: number; step: string;
  /** At or beyond these, the words say to call the vet now. */
  urgentLow: number | null; urgentHigh: number | null; decimals: number;
};

export const VITALS: Record<VitalKey, Spec> = {
  temp: { label: "Temperature", short: "Temp", unit: "°F", low: 99, high: 101.5, min: 90, max: 110, step: "0.1", urgentLow: 97, urgentHigh: 103, decimals: 1 },
  pulse: { label: "Pulse", short: "Pulse", unit: "beats a minute", low: 28, high: 44, min: 10, max: 200, step: "1", urgentLow: 20, urgentHigh: 60, decimals: 0 },
  resp: { label: "Breathing", short: "Breaths", unit: "breaths a minute", low: 8, high: 16, min: 2, max: 100, step: "1", urgentLow: 4, urgentHigh: 30, decimals: 0 },
  weight: { label: "Weight", short: "Weight", unit: "lb", low: null, high: null, min: 50, max: 3500, step: "1", urgentLow: null, urgentHigh: null, decimals: 0 },
  bcs: { label: "Body condition score", short: "Body score", unit: "of 9", low: 4, high: 6, min: 1, max: 9, step: "0.5", urgentLow: 2, urgentHigh: 8, decimals: 1 },
};

export const VITAL_KEYS = Object.keys(VITALS) as VitalKey[];

/** Usual ranges for a young horse. Anything not listed here uses the adult spec. */
const YOUNG: Record<Exclude<AgeGroup, "adult">, Partial<Record<VitalKey, Partial<Spec>>>> = {
  newborn: { temp: { low: 99.5, high: 102.1, urgentLow: 98 }, pulse: { low: 80, high: 120, urgentLow: null, urgentHigh: null }, resp: { low: 20, high: 80, urgentLow: null, urgentHigh: null } },
  foal: { temp: { low: 99.5, high: 102, urgentLow: 98 }, pulse: { low: 40, high: 80, urgentLow: null, urgentHigh: null }, resp: { low: 20, high: 40, urgentLow: null, urgentHigh: null } },
  yearling: { pulse: { low: 40, high: 60, urgentLow: null, urgentHigh: null } },
};

/** The spec for one vital at one age. */
export function vitalSpec(key: VitalKey, age: AgeGroup = "adult"): Spec {
  return age === "adult" ? VITALS[key] : { ...VITALS[key], ...(YOUNG[age][key] ?? {}) };
}

export type VitalStatus = "normal" | "low" | "high" | "urgent" | "none";
export type VitalCheck = { status: VitalStatus; words: string };

const fmt = (n: number, d: number) => (d ? n.toFixed(d) : String(Math.round(n)));

/** Is this reading in the usual range for a resting horse of this age? Weight has no range: it returns "none". */
export function checkVital(key: VitalKey, value: number, age: AgeGroup = "adult"): VitalCheck {
  const s = vitalSpec(key, age);
  if (!Number.isFinite(value)) return { status: "none", words: "No reading." };
  if (s.low == null || s.high == null) return { status: "none", words: "Weight has no normal range. Watch how it changes over time." };
  const range = `${fmt(s.low, s.decimals)} to ${fmt(s.high, s.decimals)}`;
  const name = s.label.toLowerCase();
  if (key === "bcs") {
    if (value <= (s.urgentLow ?? 0)) return { status: "urgent", words: `Very thin (${range} is the usual range). Talk to your vet about feeding and health.` };
    if (value >= (s.urgentHigh ?? 9)) return { status: "urgent", words: `Very heavy (${range} is the usual range). Extra weight raises the risk of founder and metabolic trouble: talk to your vet.` };
    if (value < s.low) return { status: "low", words: `A little thin (${range} is the usual range).` };
    if (value > s.high) return { status: "high", words: `A little heavy (${range} is the usual range).` };
    return { status: "normal", words: `In the usual range (${range}).` };
  }
  if (s.urgentHigh != null && value >= s.urgentHigh) return { status: "urgent", words: `Well above normal for ${name} (${range}). Call your vet now.` };
  if (s.urgentLow != null && value <= s.urgentLow) return { status: "urgent", words: `Well below normal for ${name} (${range}). Call your vet now.` };
  if (value > s.high) return { status: "high", words: `A little above normal for ${name} (${range}). Check again in a few minutes, keep an eye on your horse, and call your vet if it stays up.` };
  if (value < s.low) return { status: "low", words: `A little below normal for ${name} (${range}). Check again in a few minutes and call your vet if it stays low.` };
  return { status: "normal", words: `In the usual range (${range}).` };
}

// ---------------------------------------------------------------- units
export const fToC = (f: number) => ((f - 32) * 5) / 9;
export const cToF = (c: number) => (c * 9) / 5 + 32;
export const lbToKg = (lb: number) => lb / 2.2046226218;
export const kgToLb = (kg: number) => kg * 2.2046226218;

/** The temperature a person typed, in °F. A number under 60 is read as °C (a horse is never 60 °F). */
export function tempToF(v: number, unit: "F" | "C" | null = null): number {
  const c = unit === "C" || (unit === null && v < 60);
  return c ? cToF(v) : v;
}

// ---------------------------------------------------------------- full exam
export type Quad = "ul" | "ur" | "ll" | "lr";
export const QUADS: { key: Quad; label: string }[] = [
  { key: "ul", label: "Upper left (left flank, high)" }, { key: "ur", label: "Upper right (right flank, high)" },
  { key: "ll", label: "Lower left (left flank, low)" }, { key: "lr", label: "Lower right (right flank, low)" },
];
export type Gut = "normal" | "reduced" | "absent" | "increased";
export const GUT_WORDS: Record<Gut, string> = { normal: "Normal gurgles", reduced: "Quieter than usual", absent: "Silent", increased: "Louder or more than usual" };
export type Gums = "pink" | "pale" | "white" | "bright_red" | "dark" | "blue_purple" | "yellow";
export const GUM_WORDS: Record<Gums, string> = { pink: "Pink and moist", pale: "Pale", white: "White or gray", bright_red: "Bright red", dark: "Dark red or brick", blue_purple: "Blue or purple", yellow: "Yellow" };
export type Foot = "lf" | "rf" | "lh" | "rh";
export const FEET: { key: Foot; label: string }[] = [
  { key: "lf", label: "Left front" }, { key: "rf", label: "Right front" }, { key: "lh", label: "Left hind" }, { key: "rh", label: "Right hind" },
];
export type DigitalPulse = "normal" | "strong" | "bounding";
export const DP_WORDS: Record<DigitalPulse, string> = { normal: "Faint or hard to find (normal)", strong: "Easy to find, a bit strong", bounding: "Strong and pounding" };
export type Manure = "normal" | "dry" | "loose" | "none";
export type Appetite = "normal" | "less" | "none";
export type Water = "normal" | "less" | "more" | "none";
export type Attitude = "bright" | "quiet" | "dull" | "depressed";
export const ATTITUDE_WORDS: Record<Attitude, string> = { bright: "Bright and alert", quiet: "A bit quiet", dull: "Dull, not interested", depressed: "Head low, depressed" };

/** What a full exam holds. Saved inside a care record's details as {exam: ...}. */
export type Exam = {
  gut?: Partial<Record<Quad, Gut>>; gums?: Gums; crt?: number; skin?: number;
  dp?: Partial<Record<Foot, DigitalPulse>>; manure?: Manure; eating?: Appetite; water?: Water; attitude?: Attitude;
};

const pick = <T extends string>(v: unknown, ok: readonly T[]): T | undefined => (typeof v === "string" && (ok as readonly string[]).includes(v) ? (v as T) : undefined);
const GUTS = ["normal", "reduced", "absent", "increased"] as const;
const DPS = ["normal", "strong", "bounding"] as const;

/** Keep only what is valid in an exam (it comes from a form or from old records). Empty fields are dropped. */
export function cleanExam(x: unknown): Exam | undefined {
  if (!x || typeof x !== "object") return undefined;
  const o = x as Record<string, unknown>;
  const e: Exam = {};
  const g = (o.gut ?? {}) as Record<string, unknown>, d = (o.dp ?? {}) as Record<string, unknown>;
  for (const q of QUADS) { const v = pick(g[q.key], GUTS); if (v) (e.gut ??= {})[q.key] = v; }
  for (const f of FEET) { const v = pick(d[f.key], DPS); if (v) (e.dp ??= {})[f.key] = v; }
  const gums = pick(o.gums, ["pink", "pale", "white", "bright_red", "dark", "blue_purple", "yellow"] as const); if (gums) e.gums = gums;
  const crt = num(o.crt); if (crt != null && crt >= 0 && crt <= 20) e.crt = Math.round(crt * 10) / 10;
  const skin = num(o.skin); if (skin != null && skin >= 0 && skin <= 30) e.skin = Math.round(skin * 10) / 10;
  const m = pick(o.manure, ["normal", "dry", "loose", "none"] as const); if (m) e.manure = m;
  const eat = pick(o.eating, ["normal", "less", "none"] as const); if (eat) e.eating = eat;
  const w = pick(o.water, ["normal", "less", "more", "none"] as const); if (w) e.water = w;
  const at = pick(o.attitude, ["bright", "quiet", "dull", "depressed"] as const); if (at) e.attitude = at;
  return Object.keys(e).length ? e : undefined;
}

export type Flag = { level: "watch" | "call"; text: string };

/** Lines from a full exam that are outside what is usual. Thresholds are in VITAL_NUMBER_SOURCES. */
export function examFlags(e: Exam | undefined): Flag[] {
  if (!e) return [];
  const out: Flag[] = [];
  const quiet = QUADS.filter((q) => e.gut?.[q.key] === "absent");
  if (quiet.length) out.push({ level: "call", text: `No gut sounds on the ${quiet.map((q) => (q.label.split(" (")[0] ?? "").toLowerCase()).join(", ")}. Silence is a colic warning sign.` });
  const reduced = QUADS.filter((q) => e.gut?.[q.key] === "reduced" || e.gut?.[q.key] === "increased");
  if (!quiet.length && reduced.length) out.push({ level: "watch", text: "Gut sounds are quieter or louder than usual in at least one spot. Listen again in 15 minutes." });
  if (e.gums && e.gums !== "pink") {
    const shock = e.gums === "white" || e.gums === "blue_purple";
    out.push({ level: shock || e.gums === "dark" || e.gums === "bright_red" ? "call" : "watch",
      text: `${GUM_WORDS[e.gums]} gums. ${shock ? "White, gray, blue or purple gums can mean blood loss or shock." : "Healthy gums are pink and moist."}` });
  }
  if (e.crt != null) {
    if (e.crt > 3) out.push({ level: "call", text: `Gums took ${e.crt} seconds to turn pink again after a press. Over 3 seconds: call your vet.` });
    else if (e.crt > 2) out.push({ level: "watch", text: `Gums took ${e.crt} seconds to turn pink again. Usual is 2 seconds or less.` });
  }
  if (e.skin != null) {
    if (e.skin > 4) out.push({ level: "call", text: `The skin pinch took ${e.skin} seconds to flatten. Over 4 seconds means dehydration.` });
    else if (e.skin > 2) out.push({ level: "watch", text: `The skin pinch took ${e.skin} seconds to flatten. Usual is 2 seconds or less. Offer water and check again.` });
  }
  const bounding = FEET.filter((f) => e.dp?.[f.key] === "bounding");
  if (bounding.length) out.push({ level: "call", text: `Pounding pulse at the ${bounding.map((f) => f.label.toLowerCase()).join(", ")} foot. This can be a sign of foot pain such as laminitis: call your vet.` });
  else if (FEET.some((f) => e.dp?.[f.key] === "strong")) out.push({ level: "watch", text: "A strong pulse at a foot. Check again in an hour and write it down." });
  if (e.manure === "none") out.push({ level: "call", text: "No manure. With belly pain this is a colic warning." });
  else if (e.manure === "dry" || e.manure === "loose") out.push({ level: "watch", text: `Manure is ${e.manure === "dry" ? "dry and hard" : "loose"}.` });
  if (e.eating === "none") out.push({ level: "call", text: "Not eating." });
  else if (e.eating === "less") out.push({ level: "watch", text: "Eating less than usual." });
  if (e.water === "none") out.push({ level: "watch", text: "Not drinking." });
  else if (e.water === "less") out.push({ level: "watch", text: "Drinking less than usual." });
  if (e.attitude === "depressed") out.push({ level: "call", text: "Head low and depressed." });
  else if (e.attitude === "dull" || e.attitude === "quiet") out.push({ level: "watch", text: `Attitude is ${e.attitude === "dull" ? "dull" : "a bit quiet"}.` });
  return out;
}

// ---------------------------------------------------------------- readings
/** One saved reading: what a care record's details hold. Always stored in °F and lb. */
export type VitalDetails = { vitals?: true; temp_f?: number; pulse?: number; resp?: number; weight_lb?: number; bcs?: number; note?: string; age_group?: AgeGroup; exam?: Exam };
export type Reading = { id: string; date: string; temp?: number; pulse?: number; resp?: number; weight?: number; bcs?: number; note?: string; ageGroup?: AgeGroup; exam?: Exam };

const num = (v: unknown): number | undefined => {
  const n = typeof v === "string" ? Number(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : undefined;
};

/** A record's details to a reading (null when it has no numbers and no exam at all). */
export function toReading(id: string, date: string, d: Record<string, unknown> | null | undefined): Reading | null {
  const x = d ?? {};
  const r: Reading = { id, date, temp: num(x.temp_f), pulse: num(x.pulse), resp: num(x.resp), weight: num(x.weight_lb), bcs: num(x.bcs),
    note: typeof x.note === "string" && x.note ? x.note : undefined, ageGroup: pick(x.age_group, ["newborn", "foal", "yearling", "adult"] as const), exam: cleanExam(x.exam) };
  return [r.temp, r.pulse, r.resp, r.weight, r.bcs].some((v) => v != null) || r.exam ? r : null;
}

export type Entered = { temp?: number; tempUnit?: "F" | "C"; pulse?: number; resp?: number; weight?: number; weightUnit?: "lb" | "kg"; bcs?: number; note?: string; ageGroup?: AgeGroup; exam?: unknown };
export type EnteredResult = { ok: true; details: VitalDetails } | { ok: false; error: string };

/** Check what was typed and turn it into what we save (°F and lb). At least one number or one exam field is needed. */
export function readEntered(e: Entered): EnteredResult {
  const d: VitalDetails = { vitals: true };
  const inRange = (key: VitalKey, v: number) => v >= VITALS[key].min && v <= VITALS[key].max;
  if (e.temp != null) {
    const f = Math.round(tempToF(e.temp, e.tempUnit ?? null) * 10) / 10;
    if (!inRange("temp", f)) return { ok: false, error: "That temperature doesn't look right. A horse's is usually between 97 and 106 °F (36 to 41 °C)." };
    d.temp_f = f;
  }
  if (e.pulse != null) {
    if (!inRange("pulse", e.pulse)) return { ok: false, error: "That pulse doesn't look right. Count beats for 15 seconds and multiply by 4." };
    d.pulse = Math.round(e.pulse);
  }
  if (e.resp != null) {
    if (!inRange("resp", e.resp)) return { ok: false, error: "That breathing rate doesn't look right. Count breaths for 15 seconds and multiply by 4." };
    d.resp = Math.round(e.resp);
  }
  if (e.weight != null) {
    const lb = e.weightUnit === "kg" ? kgToLb(e.weight) : e.weight;
    if (!inRange("weight", lb)) return { ok: false, error: "That weight doesn't look right for a horse." };
    d.weight_lb = Math.round(lb * 10) / 10;
  }
  if (e.bcs != null) {
    if (!inRange("bcs", e.bcs)) return { ok: false, error: "Body condition score goes from 1 (very thin) to 9 (very heavy)." };
    d.bcs = Math.round(e.bcs * 2) / 2;
  }
  const exam = cleanExam(e.exam);
  if (exam) d.exam = exam;
  if (isAgeGroup(e.ageGroup)) d.age_group = e.ageGroup;
  if (e.note) d.note = e.note.trim().slice(0, 300);
  if (d.temp_f == null && d.pulse == null && d.resp == null && d.weight_lb == null && d.bcs == null && !d.exam)
    return { ok: false, error: "Add at least one number: temperature, pulse, breathing, weight or body score." };
  return { ok: true, details: d };
}

// ---------------------------------------------------------------- personal baseline
export const BASELINE_MIN_READINGS = 5;
/** The smallest spread we allow, so a horse whose first five readings were identical doesn't flag every tiny change. Our choice. */
const MIN_SD: Record<VitalKey, number> = { temp: 0.3, pulse: 2, resp: 1.5, weight: 10, bcs: 0.25 };
export type Baseline = { n: number; mean: number; sd: number; lo: number; hi: number };

/** A horse's own usual band: mean plus or minus 2 standard deviations, once there are 5 or more readings. Otherwise null. */
export function baselineOf(values: number[], key: VitalKey): Baseline | null {
  const v = values.filter(Number.isFinite);
  if (v.length < BASELINE_MIN_READINGS) return null;
  const mean = v.reduce((a, b) => a + b, 0) / v.length;
  const sd = Math.sqrt(v.reduce((a, b) => a + (b - mean) ** 2, 0) / (v.length - 1));
  const s = Math.max(sd, MIN_SD[key]);
  return { n: v.length, mean, sd: s, lo: mean - 2 * s, hi: mean + 2 * s };
}

export type BaselineCheck = { outside: boolean; direction: "above" | "below" | null; words: string };
/** Is a value outside this horse's own usual band? Baseline should come from earlier readings, not the one being tested. */
export function checkBaseline(key: VitalKey, value: number, b: Baseline | null): BaselineCheck {
  if (!b) return { outside: false, direction: null, words: "" };
  const d = VITALS[key].decimals;
  const r = (n: number) => (d ? n.toFixed(d) : String(Math.round(n)));
  if (value > b.hi) return { outside: true, direction: "above", words: `Higher than ${VITALS[key].label.toLowerCase()} usually is for this horse (usual ${r(b.lo)} to ${r(b.hi)}, from ${b.n} readings), even if it is inside the textbook range.` };
  if (value < b.lo) return { outside: true, direction: "below", words: `Lower than ${VITALS[key].label.toLowerCase()} usually is for this horse (usual ${r(b.lo)} to ${r(b.hi)}, from ${b.n} readings), even if it is inside the textbook range.` };
  return { outside: false, direction: null, words: "" };
}

/** Baseline for each vital from all readings except the newest one for that vital, newest reading checked against it. */
export function baselineFlags(readings: Reading[]): { key: VitalKey; value: number; date: string; check: BaselineCheck; baseline: Baseline }[] {
  const out: { key: VitalKey; value: number; date: string; check: BaselineCheck; baseline: Baseline }[] = [];
  for (const key of ["temp", "pulse", "resp", "weight", "bcs"] as VitalKey[]) {
    const pts = series(readings, key);
    if (pts.length < BASELINE_MIN_READINGS + 1) continue;
    const last = need(pts[pts.length - 1], "pts[pts.length - 1]");
    const b = baselineOf(pts.slice(0, -1).map((p) => p.value), key);
    if (!b) continue;
    const c = checkBaseline(key, last.value, b);
    if (c.outside) out.push({ key, value: last.value, date: last.date, check: c, baseline: b });
  }
  return out;
}

/** The horse's own usual numbers from every reading (for the emergency card). Null for a vital with fewer than 5 readings. */
export function usualNumbers(readings: Reading[]): Partial<Record<VitalKey, Baseline>> {
  const o: Partial<Record<VitalKey, Baseline>> = {};
  for (const key of ["temp", "pulse", "resp"] as VitalKey[]) { const b = baselineOf(series(readings, key).map((p) => p.value), key); if (b) o[key] = b; }
  return o;
}

// ---------------------------------------------------------------- trend alerts
export const TEMP_RISE = { readings: 3, totalF: 1, withinDays: 7 };
export const WEIGHT_CHANGE = { pct: 4, days: 30 };
export const BCS_DROP = { points: 1, days: 30 };
const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 86_400_000);

export type Trend = { kind: "temp" | "weight" | "bcs"; level: "watch" | "call"; words: string };

/** Alerts that come from change over time. Needs the readings of one horse. */
export function trendAlerts(readings: Reading[]): Trend[] {
  const out: Trend[] = [];
  const temps = series(readings, "temp");
  const lastN = temps.slice(-TEMP_RISE.readings);
  if (lastN.length === TEMP_RISE.readings && dayDiff(need(lastN[0], "lastN[0]").date, need(lastN[lastN.length - 1], "lastN[lastN.length - 1]").date) <= TEMP_RISE.withinDays) {
    const rising = lastN.every((p, i) => i === 0 || p.value > need(lastN[i - 1], "lastN[i - 1]").value);
    const rise = need(lastN[lastN.length - 1], "lastN[lastN.length - 1]").value - need(lastN[0], "lastN[0]").value;
    if (rising && rise >= TEMP_RISE.totalF - 1e-9)
      out.push({ kind: "temp", level: need(lastN[lastN.length - 1], "lastN[lastN.length - 1]").value > 101.5 ? "call" : "watch", words: `Temperature has risen over the last ${TEMP_RISE.readings} readings (${lastN.map((p) => p.value).join(", ")} °F). ${need(lastN[lastN.length - 1], "lastN[lastN.length - 1]").value > 101.5 ? "The latest is over 101.5 °F: call your vet." : "Take it again today and keep an eye on your horse."}` });
  }
  const w = series(readings, "weight");
  if (w.length >= 2) {
    const last = need(w[w.length - 1], "w[w.length - 1]");
    const old = w.slice(0, -1).find((p) => dayDiff(p.date, last.date) <= WEIGHT_CHANGE.days);
    if (old) {
      const pct = ((last.value - old.value) / old.value) * 100;
      if (Math.abs(pct) >= WEIGHT_CHANGE.pct - 1e-9)
        out.push({ kind: "weight", level: "watch", words: `Weight is ${pct > 0 ? "up" : "down"} ${Math.abs(Math.round(pct * 10) / 10)}% in ${dayDiff(old.date, last.date)} days (${old.value} to ${last.value} lb). Over about ${WEIGHT_CHANGE.pct}% in 30 days is more than a planned diet usually causes: tell your vet.` });
    }
  }
  const b = series(readings, "bcs");
  if (b.length >= 2) {
    const last = need(b[b.length - 1], "b[b.length - 1]");
    const old = b.slice(0, -1).filter((p) => dayDiff(p.date, last.date) <= BCS_DROP.days).sort((x, y) => y.value - x.value)[0];
    if (old && old.value - last.value >= BCS_DROP.points)
      out.push({ kind: "bcs", level: "watch", words: `Body score dropped from ${old.value} to ${last.value} in ${dayDiff(old.date, last.date)} days. Check the feed, teeth, worming and ask your vet if it is not planned.` });
  }
  return out;
}

// ---------------------------------------------------------------- call the vet now
export type VetNow = { level: "emergency" | "call" | "watch" | "ok"; title: string; reasons: string[] };
export type VetNowInput = { age?: AgeGroup; temp?: number; pulse?: number; resp?: number; exam?: Exam; bellyPain?: boolean };

/** Combines the numbers and the exam. The pulse over 60 and silent gut sounds together is the colic emergency. */
export function callVetNow(i: VetNowInput): VetNow {
  const age = i.age ?? "adult";
  const reasons: string[] = [];
  let emergency = false, call = false, watch = false;
  const silent = i.exam ? QUADS.some((q) => i.exam?.gut?.[q.key] === "absent") : false;
  const badGums = i.exam?.gums === "white" || i.exam?.gums === "blue_purple" || i.exam?.gums === "dark";
  const fastPulse = age === "adult" && i.pulse != null && i.pulse > 60;
  if (fastPulse && silent) { emergency = true; reasons.push(`Pulse ${i.pulse} (over 60) with no gut sounds: this is a colic emergency. Call your vet now.`); }
  if (fastPulse && badGums) { emergency = true; reasons.push(`Pulse ${i.pulse} with ${GUM_WORDS[i.exam!.gums!].toLowerCase()} gums can mean shock. Call your vet now.`); }
  if (fastPulse && !emergency) { call = true; reasons.push(`Pulse ${i.pulse} is over 60. A high pulse that stays high is a colic and pain warning: call your vet now.`); }
  if (age === "adult" && i.pulse != null && i.pulse > 50 && i.pulse <= 60) { watch = true; reasons.push(`Pulse ${i.pulse} is over 50. Check again in 10 minutes; call your vet if it stays up.`); }
  const spec = vitalSpec("temp", age);
  if (i.temp != null) {
    if (spec.urgentHigh != null && i.temp >= spec.urgentHigh) { call = true; reasons.push(`Temperature ${i.temp} °F is 103 or more. Call your vet now. In hot weather, start cooling at once.`); }
    else if (spec.urgentLow != null && i.temp <= spec.urgentLow) { call = true; reasons.push(`Temperature ${i.temp} °F is low for this horse. Call your vet${age === "adult" ? "" : ": a foal under 98 °F needs help"}.`); }
    else if (spec.high != null && i.temp > spec.high) { watch = true; reasons.push(`Temperature ${i.temp} °F is above the usual ${spec.high} °F. Re-take it in 10 minutes. If a fever goes with a cough, runny nose, or stumbling, call your vet.`); }
  }
  if (age === "adult" && i.resp != null && i.resp > 30) { call = true; reasons.push(`Breathing ${i.resp} a minute is over 30 at rest: call your vet.`); }
  for (const f of examFlags(i.exam)) { if (f.level === "call") { call = true; reasons.push(f.text); } else { watch = true; reasons.push(f.text); } }
  if (i.bellyPain) { call = true; reasons.push("Belly pain (pawing, looking at the flank, rolling) lasting more than 15 minutes: call your vet."); }
  const uniq = [...new Set(reasons)];
  if (emergency) return { level: "emergency", title: "Emergency: call your vet now", reasons: uniq };
  if (call) return { level: "call", title: "Call your vet now", reasons: uniq };
  if (watch) return { level: "watch", title: "Watch closely and re-check", reasons: uniq };
  return { level: "ok", title: "Nothing here says to call right now", reasons: [] };
}

// ---------------------------------------------------------------- charts
export type Point = { date: string; value: number; id: string };

/** One measurement over time, oldest first. */
export function series(readings: Reading[], key: VitalKey): Point[] {
  const pick = (r: Reading) => ({ temp: r.temp, pulse: r.pulse, resp: r.resp, weight: r.weight, bcs: r.bcs })[key];
  return readings.flatMap((r) => { const v = pick(r); return v == null ? [] : [{ date: r.date, value: v, id: r.id }]; })
    .sort((a, b) => a.date.localeCompare(b.date));
}

export type Geometry = {
  width: number; height: number; pad: { l: number; r: number; t: number; b: number };
  yMin: number; yMax: number; points: { x: number; y: number; p: Point }[]; band: { y1: number; y2: number } | null;
  yTicks: { y: number; label: number }[];
};

/** Where to draw each point in an SVG of this size. The y axis always includes the normal range, so the band is visible. */
export function chartGeometry(points: Point[], key: VitalKey, width = 640, height = 220, age: AgeGroup = "adult"): Geometry {
  const s = vitalSpec(key, age);
  const pad = { l: 46, r: 12, t: 14, b: 34 };
  const vals = points.map((p) => p.value);
  let lo = Math.min(...vals, ...(s.low != null ? [s.low] : []));
  let hi = Math.max(...vals, ...(s.high != null ? [s.high] : []));
  if (!Number.isFinite(lo)) { lo = 0; hi = 1; }
  const span = hi - lo || Math.max(1, Math.abs(hi) * 0.1);
  const yMin = lo - span * 0.12;
  const yMax = hi + span * 0.12;
  const y = (v: number) => pad.t + (1 - (v - yMin) / (yMax - yMin)) * (height - pad.t - pad.b);
  const days = points.map((p) => Date.parse(`${p.date}T12:00:00Z`));
  const d0 = Math.min(...days), d1 = Math.max(...days);
  const x = (t: number) => (d1 === d0 ? pad.l + (width - pad.l - pad.r) / 2 : pad.l + ((t - d0) / (d1 - d0)) * (width - pad.l - pad.r));
  const ticks = [0, 1, 2, 3].map((i) => { const v = yMin + ((yMax - yMin) * i) / 3; return { y: y(v), label: Math.round(v * 10) / 10 }; });
  return {
    width, height, pad, yMin, yMax,
    points: points.map((p, i) => ({ x: x((days[i] ?? 0)), y: y(p.value), p })),
    band: s.low != null && s.high != null ? { y1: y(s.high), y2: y(s.low) } : null,
    yTicks: ticks,
  };
}

/** Change between the last two weight readings, in plain words (null with fewer than two). */
export function weightChange(points: Point[]): { lb: number; pct: number; words: string } | null {
  if (points.length < 2) return null;
  const a = need(points[points.length - 2], "points[points.length - 2]").value, b = need(points[points.length - 1], "points[points.length - 1]").value;
  const lb = Math.round((b - a) * 10) / 10;
  const pct = Math.round(((b - a) / a) * 1000) / 10;
  const big = Math.abs(pct) >= 5;
  const words = lb === 0 ? "No change since the last weigh-in."
    : `${lb > 0 ? "Up" : "Down"} ${Math.abs(lb)} lb (${Math.abs(pct)}%) since the last weigh-in.${big ? " That is a big change: mention it to your vet." : ""}`;
  return { lb, pct, words };
}

/** Points from the last `days` days up to `today` (inclusive). */
export function withinDays(points: Point[], days: number, today: string): Point[] {
  return points.filter((p) => { const d = dayDiff(p.date, today); return d >= 0 && d <= days; });
}
export const CHART_RANGES = [30, 90, 365] as const;

const csvCell = (v: unknown) => { const t = v == null ? "" : String(v); return /[",\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : /^[=+\-@]/.test(t) ? `'${t}` : t; };

/** Every reading as CSV text (one row per day and reading, oldest first). */
export function readingsToCsv(readings: Reading[]): string {
  const head = ["Date", "Temperature F", "Pulse", "Breaths a minute", "Weight lb", "Body score", "Gums", "Capillary refill s", "Skin pinch s",
    "Gut upper left", "Gut upper right", "Gut lower left", "Gut lower right", "Digital pulse LF", "Digital pulse RF", "Digital pulse LH", "Digital pulse RH",
    "Manure", "Eating", "Water", "Attitude", "Note"];
  const rows = [...readings].sort((a, b) => a.date.localeCompare(b.date)).map((r) => [r.date, r.temp, r.pulse, r.resp, r.weight, r.bcs, r.exam?.gums, r.exam?.crt, r.exam?.skin,
    r.exam?.gut?.ul, r.exam?.gut?.ur, r.exam?.gut?.ll, r.exam?.gut?.lr, r.exam?.dp?.lf, r.exam?.dp?.rf, r.exam?.dp?.lh, r.exam?.dp?.rh,
    r.exam?.manure, r.exam?.eating, r.exam?.water, r.exam?.attitude, r.note]);
  return [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\n") + "\n";
}
