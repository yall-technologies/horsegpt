import { need } from "../src/core/data/need.ts";
// Blanket advice from the weather and the horse. Pure maths, no app imports (unit-tested in tests/unit/blanket.test.mjs).
// Built on the "lower critical temperature" (LCT): the cold point where a horse has to burn extra energy to stay warm.
// University extension services publish it as about 18 °F for a healthy horse in a full dry winter coat and about
// 41 °F in a summer (or clipped, or soaked) coat; horses that are young, growing or pregnant are put at about 40 °F.
// Sources are in BLANKET_SOURCES with what each one supports. Where no published number exists (thin, old, heavy,
// no shelter, "runs cold"), we say so in the reasons: those are our own adjustments, not research results.
// It is guidance, not a rule. The horse in front of you (shivering, sweating, rubbed) always wins.

export type Clip = "none" | "partial" | "full";
export type Condition = "thin" | "good" | "heavy";
export type AgeGroup = "young" | "adult" | "senior";
export type Runs = "cold" | "normal" | "warm";
export type BlanketLevel = "none" | "sheet" | "light" | "medium" | "heavy";

/** Lower critical temperatures, °F (see BLANKET_SOURCES). */
export const LCT = { winterCoat: 18, summerCoat: 41, young: 40 } as const;
/** Our own half-way point for a partial clip (between the winter-coat and summer-coat numbers). */
export const LCT_PARTIAL_CLIP = 30;

export type BlanketInput = {
  /** The coldest temperature to plan for (tonight's low, or now if colder), in °F. */
  tempF: number;
  windMph?: number | null;
  /** Rain, wet snow or sleet expected. */
  wet?: boolean;
  clipped?: Clip;
  condition?: Condition;
  age?: AgeGroup;
  /** A shed or a good windbreak the horse can get under. Default yes. */
  shelter?: boolean;
  /** "Runs cold" or "runs warm": a personal nudge of 5 degrees either way. */
  runs?: Runs;
  /** Today's high in °F, to warn when the day will be warm. */
  highF?: number | null;
};

export type BlanketAdvice = {
  level: BlanketLevel;
  /** Short answer: "Medium blanket". */
  headline: string;
  /** About how much fill, in plain words and grams. */
  fill: string;
  waterproof: boolean;
  /** The temperature the advice used, with wind chill worked in. */
  feelsF: number;
  /** The temperature this horse is comfortable down to without a blanket. */
  comfortF: number;
  reasons: string[];
  cautions: string[];
};

/** National Weather Service wind chill (valid at or below 50 °F with wind over 3 mph), else the plain temperature. */
export function feelsLike(tempF: number, windMph: number | null | undefined): number {
  const v = windMph ?? 0;
  if (tempF > 50 || v <= 3) return tempF;
  return 35.74 + 0.6215 * tempF - 35.75 * v ** 0.16 + 0.4275 * tempF * v ** 0.16;
}

/** The temperature (°F) this horse is comfortable down to without a blanket, and why. */
export function comfortPoint(i: Pick<BlanketInput, "clipped" | "condition" | "age" | "wet" | "shelter" | "runs">): { comfortF: number; reasons: string[] } {
  let c: number = LCT.winterCoat;
  const reasons: string[] = [`A healthy adult in a full, dry winter coat is comfortable down to about ${LCT.winterCoat} °F (university extension figure).`];
  const raise = (to: number, why: string) => { if (to > c) { c = to; reasons.push(why); } };
  if (i.clipped === "full") raise(LCT.summerCoat, `Fully clipped: no winter coat, so the cold point is like a summer coat, about ${LCT.summerCoat} °F.`);
  else if (i.clipped === "partial") raise(LCT_PARTIAL_CLIP, `Partly clipped: about half way between a winter and a summer coat, ${LCT_PARTIAL_CLIP} °F (our estimate).`);
  if (i.wet) raise(LCT.summerCoat, `A soaked coat stops insulating, so we treat it like a summer coat: about ${LCT.summerCoat} °F. As little as 0.1 inch of rain can do it.`);
  if (i.age === "young") raise(LCT.young, `Young, growing horses: about ${LCT.young} °F.`);
  if (i.age === "senior") { c += 10; reasons.push("Older horses hold heat less well: about 10 degrees sooner (our own rule, extension services list old age as a reason to blanket but give no number)."); }
  if (i.condition === "thin") { c += 10; reasons.push("Thin horses (body condition 3 or less) have less fat: about 10 degrees sooner (our own rule; the number is not published)."); }
  else if (i.condition === "heavy") { c -= 5; reasons.push("A well-covered horse holds heat better: about 5 degrees later (our own rule)."); }
  if (i.shelter === false) { c += 5; reasons.push("No shed or windbreak: about 5 degrees sooner (our own rule; wind chill is counted separately)."); }
  if (i.runs === "cold") { c += 5; reasons.push("You said this horse runs cold: 5 degrees sooner."); }
  else if (i.runs === "warm") { c -= 5; reasons.push("You said this horse runs warm: 5 degrees later."); }
  return { comfortF: c, reasons };
}

const FILL: Record<BlanketLevel, string> = {
  none: "No blanket",
  sheet: "A sheet, no fill (a rain sheet or turnout sheet)",
  light: "Under 150 g of fill (a light blanket, often about 100 g)",
  medium: "About 150 to 225 g of fill (a medium blanket)",
  heavy: "About 250 to 400 g of fill (a heavy blanket)",
};
const HEAD: Record<BlanketLevel, string> = {
  none: "No blanket needed", sheet: "Rain sheet", light: "Light blanket", medium: "Medium blanket", heavy: "Heavy blanket",
};

export function blanketAdvice(i: BlanketInput): BlanketAdvice {
  const feelsF = Math.round(feelsLike(i.tempF, i.windMph));
  const { comfortF, reasons } = comfortPoint(i);
  const gap = comfortF - feelsF; // degrees below the comfort point
  let level: BlanketLevel = gap <= 0 ? "none" : gap <= 12 ? "light" : gap <= 25 ? "medium" : "heavy";
  // Wet and not cold enough for fill: a waterproof sheet keeps the coat dry, mostly for clipped, thin, old or young horses.
  if (level === "none" && i.wet && feelsF < comfortF + 30 && (i.clipped !== "none" && i.clipped !== undefined || i.condition === "thin" || i.age !== "adult" && i.age !== undefined)) level = "sheet";
  const waterproof = !!i.wet && level !== "none";
  const cautions: string[] = ["Check under the blanket every day for sweat, rubs and a good fit, and feel the chest or flank to judge warmth: the ears and legs can be cool on a warm horse."];
  if (level !== "none" && i.highF != null && i.highF >= comfortF + 25) cautions.push("It warms up during the day: take the blanket off or swap to a lighter one so the horse doesn't sweat.");
  if (level === "none" && gap > -6) cautions.push("Close to the line: watch for shivering, a tucked tail or a hunched stance, and blanket if you see them.");
  if (feelsF >= 65 && level === "none") cautions.length = 1;
  if (level !== "none" && feelsF > 50) cautions.push("It isn't cold. Only blanket for rain or a clipped horse that is shivering.");
  if (level === "none" && i.condition === "thin") cautions.push("Thin horses do better with extra hay on cold days: hay keeps a horse warm from the inside.");
  return { level, headline: HEAD[level], fill: FILL[level], waterproof, feelsF, comfortF, reasons, cautions };
}

export type ForecastDay = { date?: string; name?: string; highF: number | null; lowF: number | null; rainPct: number | null; text: string; windMph?: number | null };
export type ForecastLike = {
  now: { tempF: number | null; windMph: number | null; text: string };
  days: ForecastDay[];
  tonight?: { lowF: number | null; text: string; rainPct: number | null; windMph: number | null } | null;
};
const WET_WORDS = /rain|shower|drizzle|snow|sleet|freezing|storm/i;
const isWet = (text: string, rainPct: number | null) => WET_WORDS.test(text) && (rainPct ?? 100) >= 40;

/** The weather part of the input, from the forecast the weather page already loads. null when there is no temperature. */
export function weatherInput(f: ForecastLike): Pick<BlanketInput, "tempF" | "windMph" | "wet" | "highF"> | null {
  const next = f.days[0];
  // Tonight's low when we have it (the days list starts tomorrow); else tomorrow night's low, as before.
  const night = f.tonight?.lowF ?? next?.lowF ?? null;
  const temps = [f.now.tempF, night].filter((x): x is number => x != null);
  if (!temps.length) return null;
  const wet = WET_WORDS.test(f.now.text) || (f.tonight ? isWet(f.tonight.text, f.tonight.rainPct) : next ? (next.rainPct ?? 0) >= 50 && WET_WORDS.test(next.text) : false);
  return { tempF: Math.min(...temps), windMph: Math.max(f.now.windMph ?? 0, f.tonight?.windMph ?? 0) || f.now.windMph, wet, highF: next?.highF ?? f.now.tempF };
}


// ------------------------------------------------------------------ per-horse profile
export type HorseProfile = { clipped: Clip; condition: Condition; age: AgeGroup; shelter: boolean; runs: Runs; /** Blanket size in inches (center of chest to tail), if measured. */ sizeIn?: number | null };
export const DEFAULT_PROFILE: HorseProfile = { clipped: "none", condition: "good", age: "adult", shelter: true, runs: "normal", sizeIn: null };

/** Age group from the foal year (under 3 = young, 20 or older = senior), the same bands the blanket card uses. */
export function ageGroup(foalYear: number | null | undefined, thisYear: number): AgeGroup {
  if (!foalYear) return "adult";
  const age = thisYear - foalYear;
  return age < 3 ? "young" : age >= 20 ? "senior" : "adult";
}

/** Read a saved profile (care_records.details) defensively: anything odd falls back to the default. */
export function readProfile(d: unknown, fallbackAge: AgeGroup = "adult"): HorseProfile {
  const o = (d && typeof d === "object" ? d : {}) as Record<string, unknown>;
  const pick = <T extends string>(v: unknown, ok: readonly T[], dflt: T): T => (ok as readonly unknown[]).includes(v) ? (v as T) : dflt;
  const size = Number(o.size_in);
  return {
    clipped: pick(o.clipped, ["none", "partial", "full"] as const, "none"),
    condition: pick(o.condition, ["thin", "good", "heavy"] as const, "good"),
    age: pick(o.age, ["young", "adult", "senior"] as const, fallbackAge),
    shelter: o.shelter === false ? false : true,
    runs: pick(o.runs, ["cold", "normal", "warm"] as const, "normal"),
    sizeIn: Number.isFinite(size) && size >= 30 && size <= 100 ? size : null,
  };
}

// ------------------------------------------------------------------ levels and your own blankets
export const LEVEL_RANK: Record<BlanketLevel, number> = { none: 0, sheet: 1, light: 2, medium: 3, heavy: 4 };

/** Which level a blanket is, from its grams of fill. 0 = a sheet. 150 to 249 = medium, 250 and up = heavy (University of Kentucky fill ranges). */
export function levelOfFill(fillG: number): BlanketLevel {
  if (fillG <= 0) return "sheet";
  if (fillG < 150) return "light";
  if (fillG < 250) return "medium";
  return "heavy";
}

export type OwnBlanket = { id: string; name: string; fillG: number | null; waterproof: boolean | null; sizeIn: number | null; horseId: string | null };
export type BlanketPick = { blanket: OwnBlanket | null; note: string };

/** Which of your blankets to use for a level. Wet weather prefers a waterproof one. Your own horse's blankets come first. */
export function matchBlanket(level: BlanketLevel, wet: boolean, horseId: string, profileSizeIn: number | null | undefined, list: OwnBlanket[]): BlanketPick {
  if (level === "none") return { blanket: null, note: "" };
  const mine = list.filter((b) => b.fillG != null && (b.horseId === horseId || b.horseId == null));
  if (!mine.length) return { blanket: null, note: list.length ? "None of your blankets say how much fill they have, or they belong to another horse. Add the fill grams in Your blankets." : "No blankets saved yet. Add yours in Your blankets and this will say which to use." };
  const rank = (b: OwnBlanket) => LEVEL_RANK[levelOfFill(b.fillG as number)];
  const want = LEVEL_RANK[level];
  const sizeGap = (b: OwnBlanket) => (profileSizeIn != null && b.sizeIn != null ? Math.abs(b.sizeIn - profileSizeIn) : 0);
  const score = (b: OwnBlanket) => {
    const r = rank(b);
    const off = r === want ? 0 : r > want ? 10 * (r - want) : 100 * (want - r); // a bit too warm beats too cool
    return off + (wet && b.waterproof === false ? 5 : 0) + (b.horseId === horseId ? 0 : 1) + sizeGap(b);
  };
  const best = need([...mine].sort((a, b) => score(a) - score(b))[0], "[...mine].sort((a, b) => score(a) - score(b))[0]");
  const r = rank(best);
  const notes: string[] = [];
  if (r < want) notes.push("Your blankets are all lighter than advised: add a liner or fleece under it, or ask about a heavier one.");
  if (r > want) notes.push("Your closest blanket is heavier than advised: watch for sweat and take it off early.");
  if (wet && best.waterproof === false) notes.push("It isn't waterproof, and rain is coming: a wet blanket is worse than none.");
  if (wet && best.waterproof == null) notes.push("Check that it is waterproof: rain is coming.");
  if (sizeGap(best) > 2) notes.push(`It is size ${best.sizeIn} and this horse measures ${profileSizeIn}: check the fit.`);
  return { blanket: best, note: notes.join(" ") };
}

// ------------------------------------------------------------------ 7-day plan
export type PlanDay = {
  date: string; name: string;
  /** The coldest it is when you put the blanket on in the morning (last night's low, or now for today). */
  morningF: number | null;
  highF: number | null;
  /** This night's low. */
  nightF: number | null;
  morning: BlanketAdvice | null;
  night: BlanketAdvice | null;
  /** What to change to around midday, when the day is warm enough that the morning blanket is too much. */
  midday: BlanketLevel | null;
  /** Plain words: when to swap. */
  swaps: string[];
  warnings: string[];
};

export const SWING_WARN_F = 30; // our own: a day-to-night swing this big is worth a plan, not a single blanket

/** Seven days (or as many as the forecast has): a morning pick, a night pick, when to swap, and warnings. */
export function planWeek(f: ForecastLike & { days: (ForecastDay & { date: string; name: string })[] }, profile: HorseProfile, todayName = "Today"): PlanDay[] {
  const out: PlanDay[] = [];
  const adv = (tempF: number, wet: boolean, wind: number | null | undefined, highF: number | null) => blanketAdvice({ ...profile, tempF, wet, windMph: wind, highF });
  const rows: { date: string; name: string; morningF: number | null; highF: number | null; nightF: number | null; wet: boolean; nightWet: boolean; wind: number | null }[] = [];
  if (f.tonight || f.now.tempF != null) {
    rows.push({ date: "today", name: todayName, morningF: f.now.tempF, highF: null, nightF: f.tonight?.lowF ?? null, wet: isWet(f.now.text, null), nightWet: f.tonight ? isWet(f.tonight.text, f.tonight.rainPct) : false, wind: Math.max(f.now.windMph ?? 0, f.tonight?.windMph ?? 0) || null });
  }
  let prevLow: number | null = f.tonight?.lowF ?? null;
  for (const d of f.days) {
    const wet = isWet(d.text, d.rainPct);
    rows.push({ date: d.date, name: d.name, morningF: prevLow ?? d.lowF, highF: d.highF, nightF: d.lowF, wet, nightWet: wet, wind: d.windMph ?? null });
    prevLow = d.lowF;
  }
  rows.forEach((r, i) => {
    const warnings: string[] = [];
    const swaps: string[] = [];
    const morning = r.morningF != null ? adv(r.morningF, r.wet, r.wind, r.highF) : null;
    const night = r.nightF != null ? adv(r.nightF, r.nightWet, r.wind, null) : null;
    let midday: BlanketLevel | null = null;
    if (morning && morning.level !== "none" && r.highF != null) {
      const day = adv(r.highF, r.wet, r.wind, null);
      if (LEVEL_RANK[day.level] < LEVEL_RANK[morning.level]) {
        midday = day.level;
        swaps.push(day.level === "none" ? `Take the blanket off by late morning: it warms up to ${Math.round(r.highF)} °F.` : `Change to a ${day.headline.toLowerCase()} by late morning: it warms up to ${Math.round(r.highF)} °F.`);
      }
    }
    const dayLevel = midday ?? morning?.level ?? "none";
    if (night && LEVEL_RANK[night.level] > LEVEL_RANK[dayLevel]) swaps.push(night.level === "none" ? "" : `Change to a ${night.headline.toLowerCase()} at evening feeding, before it gets cold.`);
    else if (night && LEVEL_RANK[night.level] < LEVEL_RANK[dayLevel] && midday == null) swaps.push(night.level === "none" ? "Take the blanket off at evening feeding." : `Change to a ${night.headline.toLowerCase()} at evening feeding.`);
    if (r.highF != null && r.nightF != null && r.highF - r.nightF >= SWING_WARN_F) warnings.push(`Big swing: ${Math.round(r.highF)} °F in the day and ${Math.round(r.nightF)} °F at night (${Math.round(r.highF - r.nightF)} degrees). One blanket all day will be too warm or too cool: plan to swap.`);
    if (r.morningF != null && r.highF != null && r.highF - r.morningF >= SWING_WARN_F && !warnings.length) warnings.push(`Warms up ${Math.round(r.highF - r.morningF)} degrees from morning to afternoon: check for sweat under the blanket.`);
    const next = rows[i + 1];
    const freezeAfter = (r.nightF != null && r.nightF <= 32) || (next?.morningF != null && next.morningF <= 32);
    if ((r.wet || r.nightWet) && freezeAfter) warnings.push("Rain then freeze: a wet coat or wet blanket freezes and stops insulating. Use a waterproof blanket, bring a wet horse in to dry, and swap a soaked blanket for a dry one before dark.");
    out.push({ date: r.date, name: r.name, morningF: r.morningF, highF: r.highF, nightF: r.nightF, morning, night, midday, swaps: swaps.filter(Boolean), warnings });
  });
  return out;
}

/** Everyone's pick for tonight: one row per horse. */
export function barnTonight(horses: { id: string; name: string; profile: HorseProfile }[], w: { tempF: number; windMph?: number | null; wet: boolean }, blankets: OwnBlanket[] = []) {
  return horses.map((h) => {
    const advice = blanketAdvice({ ...h.profile, tempF: w.tempF, windMph: w.windMph, wet: w.wet });
    const pick = matchBlanket(advice.level, w.wet, h.id, h.profile.sizeIn, blankets);
    return { id: h.id, name: h.name, advice, pick };
  }).sort((a, b) => LEVEL_RANK[b.advice.level] - LEVEL_RANK[a.advice.level] || a.name.localeCompare(b.name));
}

// ------------------------------------------------------------------ sizing
/** Blanket size in whole inches from the tape reading (center of chest, along the side, to the center of the tail / the buttock). */
export function blanketSize(measure: number, unit: "in" | "cm"): { ok: true; sizeIn: number; measureIn: number } | { ok: false; error: string } {
  const inch = unit === "cm" ? measure / 2.54 : measure;
  if (!Number.isFinite(inch) || inch <= 0) return { ok: false, error: "Enter the tape reading." };
  if (inch < 40 || inch > 95) return { ok: false, error: unit === "cm" ? "That is outside 100 to 240 cm. Measure again from the center of the chest to the tail." : "That is outside 40 to 95 inches. Measure again from the center of the chest to the tail." };
  return { ok: true, sizeIn: Math.round(inch), measureIn: Math.round(inch * 10) / 10 };
}

export const BLANKET_SOURCES = [
  { label: "University of Minnesota Extension: Caring for your horse in the winter", href: "https://extension.umn.edu/agriculture/animals-and-livestock/horse/caring-for-your-horse-in-the-winter",
    supports: "Lower critical temperature 41 °F summer coat, 18 °F winter coat; 1% more energy per degree below 18 °F; 0.1 inch of rain can matter; blanket when clipped, wet, very young or old, not acclimated, body condition 3 or less.", checked: "checked 2026-12-16" },
  { label: "Utah State University Extension: Caring for horses in cold weather", href: "https://extension.usu.edu/equine/research/caring-for-horses-in-cold-weather",
    supports: "18 °F winter coat, 40 °F summer coat; young, growing or pregnant horses at 40 °F; horses used to extreme cold down to 5 °F.", checked: "checked 2026-12-16" },
  { label: "University of Kentucky: Blanketing horses, do's and don'ts", href: "https://afs.ca.uky.edu/content/blanketing-horses-do%E2%80%99s-and-don%E2%80%99ts",
    supports: "Fill: medium 150 to 225 g, heavy 250 to 400 g, sheets no fill; chest-to-haunch measuring; between sizes choose the smaller.", checked: "checked 2026-12-16" },
  { label: "Rutgers NJAES: To blanket or not to blanket", href: "https://esc.rutgers.edu/fact_sheet/to-blanket-or-not-to-blanket/",
    supports: "Cattle figures 18 °F winter coat, 59 °F wet, clipped or summer coat, 'likely similar in horses'; we use the milder horse figure of 41 °F.", checked: "checked 2026-12-16" },
  { label: "eXtension Foundation: Blanket fit", href: "https://horses.extension.org/wp-content/uploads/2024/01/Blanket-Fit-Updated-Logo-2024.pdf", supports: "Measure from the center of the chest to the middle of the tail, in inches.", checked: "checked 2026-12-16" },
  { label: "SmartPak: How to measure a horse for a blanket", href: "https://www.smartpakequine.com/learn-products/how-to-measure-a-horse-for-a-blanket", supports: "Tape level and taut along the side over the widest part of the shoulder to where the buttock meets the tail.", checked: "checked 2026-12-16" },
] as const;
