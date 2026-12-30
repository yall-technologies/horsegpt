import { CARE_KINDS } from "./care-kinds.ts";
import { INTERVALS, rollNext, type Category } from "./due-rules.ts";
import { VITALS, checkVital, readEntered, type VitalKey } from "./vitals.ts";
import { type NumberRange, WHY_WORDS, type WhyNot, rangeIn, readNumber } from "./read-number.ts";
import { fToC, lbToKg } from "./units.ts";
import { need } from "../src/core/data/need.ts";
import { positiveCoggins } from "./coggins-saved.ts";
import { type CareDraft, EXAMPLES, type QContext, type QuickResult, type RideKind, type VitalFlag, fail } from "./quick-log-types.ts";
import { type Found, NUM, findDate, findMoney, findNextDue, hDisplay, isFail, numOf, pickHorses } from "./quick-log-find.ts";

// A whole typed number ("1,250", "38,5", "1 250"): a match never starts or stops in the middle of one.
export const TYPED = "(?<!\\d|\\d[.,]|\\s[.,])(?:\\d{1,3}(?:[ \\u00a0]\\d{3}(?!\\d))+|\\d+)(?:[.,]\\d+)*(?!\\d)";
const typed = (source: string) => new RegExp(source.replaceAll("NUM", TYPED));

// ---------------------------------------------------------------- vitals
export const VLABEL: Record<VitalKey, string> = { temp: "Temperature", pulse: "Pulse", resp: "Breathing", weight: "Weight", bcs: "Body score" };
export function parseVitals(text: string, ctx: QContext): QuickResult {
  const h = pickHorses(text, ctx, { many: false, need: true });
  if (isFail(h)) return h;
  const d = findDate(text, ctx.today, "past");
  let t = " " + d.rest.toLowerCase() + " ";
  const e: { temp?: number; tempUnit?: "F" | "C"; pulse?: number; resp?: number; weight?: number; weightUnit?: "lb" | "kg"; bcs?: number } = {};
  const grab = (re: RegExp): RegExpExecArray | null => { const m = re.exec(t); if (m) t = t.replace(m[0], " "); return m; };
  let m: RegExpExecArray | null;
  let bad: WhyNot | null = null;
  const value = (s: string | undefined, range: NumberRange) => { const r = readNumber(s, range); if (r.ok) return r.value; bad ??= r.why; return undefined; };
  if ((m = grab(typed("\\b(?:bcs|body (?:condition )?score|condition score|body condition)\\s*(?:is|of|at|:|=)?\\s*(NUM)(?:\\s*(?:\\/|out of|of)\\s*9)?\\b")))
    || (m = grab(typed("\\b(NUM)\\s*(?:\\/|out of)\\s*9\\b")))) e.bcs = value(m[1], VITALS.bcs);
  if ((m = grab(typed("\\b(?:weigh(?:s|ed)?|weight|scale)\\s*(?:is|of|at|:|=)?\\s*(NUM)\\s*(lbs?|pounds?|kgs?|kilos?|kilograms?)?\\b")))
    || (m = grab(typed("\\b(?=\\d[.,\\s]?\\d)(NUM)\\s*(lbs?|pounds?|kgs?|kilos?|kilograms?)\\b")))) {
    e.weightUnit = /^k/.test(m[2] ?? "") ? "kg" : "lb";
    e.weight = value(m[1], e.weightUnit === "kg" ? rangeIn(VITALS.weight, lbToKg) : VITALS.weight);
  }
  const pulse = { ...VITALS.pulse, whole: true }, resp = { ...VITALS.resp, whole: true };
  if ((m = grab(typed("\\b(?:pulse|heart ?rate|hr|beats)\\s*(?:is|of|at|:|=)?\\s*(NUM)\\b"))) || (m = grab(typed("\\b(NUM)\\s*(?:bpm|beats)\\b")))) e.pulse = value(m[1], pulse);
  if ((m = grab(typed("\\b(?:resp(?:iration|irations|iratory rate)?|rr|breath(?:s|ing)?(?: rate)?)\\s*(?:is|of|at|:|=)?\\s*(NUM)\\b"))) || (m = grab(typed("\\b(NUM)\\s*(?:breaths|resp)\\b")))) e.resp = value(m[1], resp);
  // temperature: "temp 99.8", "99.8", "37.5 c", "38,5", "99.8°F". With no unit said it may be either.
  const temp = (s: string | undefined) => value(s, e.tempUnit === "C" ? rangeIn(VITALS.temp, fToC) : e.tempUnit === "F" ? VITALS.temp : { min: fToC(VITALS.temp.min), max: VITALS.temp.max });
  const unitOf = (u: string | undefined) => (/^c/.test(u ?? "") ? "C" : /^f/.test(u ?? "") ? "F" : undefined);
  if ((m = grab(typed("\\b(?:temp(?:erature)?|t)\\s*(?:is|of|at|:|=)?\\s*(NUM)\\s*°?\\s*(f|c)?\\b")))
    || (m = grab(typed("\\b(NUM)\\s*°\\s*(f|c)?"))) || (m = grab(typed("\\b(NUM)\\s*(f|c|fahrenheit|celsius)\\b")))) { e.tempUnit = unitOf(m[2]); e.temp = temp(m[1]); }
  else if ((m = grab(typed("\\b(?=(?:9\\d|10\\d|3[5-9]|4[0-2])[.,]\\d(?![.,]?\\d))(NUM)\\b")))) e.temp = temp(m[1]);
  if (bad) return fail("bad_number", WHY_WORDS[bad], { examples: EXAMPLES.slice(0, 1) });
  if (e.temp != null && !e.tempUnit && e.temp < 60) e.tempUnit = "C";
  // body score when nothing else gave one but a lone digit follows the horse ("Dobe 5")
  if (e.bcs == null && e.temp == null && e.pulse == null && e.resp == null && e.weight == null) return fail("unclear", "I didn't find a number I know. Try like this:", { examples: EXAMPLES.slice(0, 1) });
  const r = readEntered(e);
  if (!r.ok) return fail("bad_number", r.error, { examples: EXAMPLES.slice(0, 1) });
  const horse = need(h.horses[0], "h.horses[0]");
  const flags: VitalFlag[] = [];
  const add = (key: VitalKey, value: number, shown: string) => {
    const c = checkVital(key, value, "adult", ctx.ranges);
    if (c.status !== "normal" && c.status !== "none") flags.push({ key, label: VLABEL[key], value: shown, status: c.status, words: c.words });
  };
  const dd = r.details;
  if (dd.temp_f != null) add("temp", dd.temp_f, `${dd.temp_f} °F`);
  if (dd.pulse != null) add("pulse", dd.pulse, `${dd.pulse}`);
  if (dd.resp != null) add("resp", dd.resp, `${dd.resp}`);
  if (dd.bcs != null) add("bcs", dd.bcs, `${dd.bcs} of 9`);
  const notes = h.note ? [h.note] : [];
  if (e.tempUnit === "C" && dd.temp_f != null) notes.push(`${e.temp} °C is ${dd.temp_f} °F. I save °F.`);
  if (e.weightUnit === "kg" && dd.weight_lb != null) notes.push(`${e.weight} kg is ${dd.weight_lb} lb. I save pounds.`);
  return { ok: true, draft: { type: "vitals", horseId: horse.id, horseName: hDisplay(horse), date: d.value ?? ctx.today, details: dd, flags }, notes };
}

// ---------------------------------------------------------------- rides
export const RIDE_KIND_LABEL: Record<RideKind, string> = { ride: "Ride", lesson: "Lesson", trail: "Trail ride", workout: "Workout", pattern: "Pattern work", fitness: "Rider fitness" };
/** How long: "20 minutes", "45 min", "1 hr", "an hour and a half", "1.5 hours", "half an hour", "1h 15m", "hour and 15". */
export function findMinutes(text: string): Found<number | null> {
  // "1,5 hours" is one and a half; "1,250 minutes" is thousands. Only numbers right before a time word.
  let t = " " + text.replace(/\d+(?:,\d+)+(?=\s*(?:(?:and|&) a half|hours?|hrs?|h|minutes?|mins?|m)\b)/gi,
    (n) => (/^[1-9]\d{0,2}(,\d{3})+$/.test(n) ? n.replace(/,/g, "") : /^\d+,\d+$/.test(n) ? n.replace(",", ".") : "")) + " ";
  let total = 0, found = false;
  const take = (re: RegExp, f: (m: RegExpExecArray) => number) => { const m = re.exec(t); if (m) { total += f(m); found = true; t = t.replace(m[0], " "); } return !!m; };
  take(/\bhalf an? hours?\b/i, () => 30);
  // "an hour and 15" (minutes word left off or not)
  take(/\b(?:an|one) hour and (\d{1,2})\b(?:\s*(?:minutes?|mins?))?/i, (m) => 60 + Number(m[1]));

  take(new RegExp(`\\b${NUM}\\s*(?:and a half|& a half)\\s*(?:hours?|hrs?)\\b`, "i"), (m) => numOf((m[1] ?? "").toLowerCase()) * 60 + 30);
  take(new RegExp(`\\b${NUM}\\s*(?:hours?|hrs?|h)\\b(?:\\s*and a half\\b)?`, "i"), (m) => Math.round(numOf((m[1] ?? "").toLowerCase()) * 60) + (/and a half/i.test(m[0]) ? 30 : 0));
  if (!found) take(/\b(?:an|one) hour\b(?:\s*and a half\b)?/i, (m) => 60 + (/and a half/i.test(m[0]) ? 30 : 0));
  take(new RegExp(`\\b(?:and\\s+)?${NUM}\\s*(?:minutes?|mins?|m)\\b`, "i"), (m) => numOf((m[1] ?? "").toLowerCase()));
  return { value: found && total > 0 && total <= 1440 ? Math.round(total) : null, rest: t.replace(/\s+/g, " ").trim() };
}
export const HOW_WORDS: [RegExp, number][] = [[/\bnot (?:great|good)\b/i, 2], [/\b(great|awesome|amazing|perfect|best|excellent)\b/i, 5], [/\b(good|nice|solid)\b/i, 4], [/\b(ok|okay|fine|alright|so-so)\b/i, 3], [/\b(rough|hard|tough|not great|meh)\b/i, 2], [/\b(bad|terrible|awful|horrible)\b/i, 1]];
export const WHAT_WORDS = /\b(barrels?|barrel pattern|poles|pole pattern|cattle|cows|cutting|roping|reining|spins|stops|lead changes|flatwork|jumping|jumps|dressage|circles|loping|trotting|cantering|conditioning|hill work|hills|trail|pattern|groundwork|lunging|longeing|ponying|hot walking)\b/gi;
export function parseRide(text: string, ctx: QContext): QuickResult {
  const h = pickHorses(text, ctx, { many: false, need: false });
  if (isFail(h)) return h;
  const mins = findMinutes(text);
  const d = findDate(mins.rest, ctx.today, "past");
  const l = text.toLowerCase();
  const kind: RideKind = /\blessons?\b/.test(l) ? "lesson"
    : /\btrail\b/.test(l) ? "trail"
    : /\b(lunged|lunging|longed|longeing|lunge|longe|ponied|hot ?walked|exercised)\b/.test(l) ? "workout"
    : /\b(pattern|patterns)\b/.test(l) ? "pattern"
    : "ride";
  const what = [...new Set((text.match(WHAT_WORDS) ?? []).map((w) => w.toLowerCase()))].slice(0, 4).join(", ") || null;
  const how = HOW_WORDS.find(([re]) => re.test(l))?.[1] ?? null;
  const notes: string[] = h.note ? [h.note] : [];
  if (!h.horses.length && ctx.horses.length > 1) notes.push("No horse named, so it's saved as your ride. Add a horse's name to log it for that horse.");
  if (mins.value == null) notes.push('No time said. Add "45 minutes" if you want the time kept.');
  const date = d.value ?? ctx.today;
  if (date > ctx.today) notes.push("That day is still ahead. Rides are for what already happened: use a reminder for what is coming.");
  const horse = h.horses[0] ?? null;
  return { ok: true, notes, draft: {
    type: "ride", kind, kindLabel: RIDE_KIND_LABEL[kind], horseId: horse?.id ?? null, horseName: horse ? hDisplay(horse) : null, date,
    minutes: mins.value, what, howItWent: how, notes: text.slice(0, 500),
  } };
}

// ---------------------------------------------------------------- care records
export type CareRule = { re: RegExp; kind: string; category: Category | null };
export const CARE_RULES: CareRule[] = [
  { re: /\bcoggins\b/i, kind: "coggins", category: "coggins" },
  { re: /\b(dewormed?|deworming|worm(?:ed|er)?|ivermectin|panacur|fenbendazole|moxidectin|pyrantel|strongid|equimax|quest)\b/i, kind: "deworm", category: "deworm" },
  { re: /\b(vaccin\w*|shots?|flu|rhino|tetanus|west nile|wnv|rabies|strangles|eewt|booster|potomac)\b/i, kind: "vaccine", category: "vaccine" },
  { re: /\b(farrier|trim(?:med)?|shoes?|shod|shoeing|reset|hoof)\b/i, kind: "trim", category: "farrier" },
  { re: /\b(dental|teeth|float(?:ed)?|tooth)\b/i, kind: "float", category: "dental" },
  { re: /\b(vet|vet visit|exam(?:ined)?|checkup|check-up|chiro\w*|massage|acupuncture|injection|injected|saw the vet|dr\.?)\b/i, kind: "vet_visit", category: null },
];
export const VACCINES: [RegExp, string][] = [
  [/flu\s*[\/-]?\s*rhino|flu and rhino/i, "Flu/Rhino"], [/west nile|wnv/i, "West Nile"], [/tetanus/i, "Tetanus"], [/rabies/i, "Rabies"], [/strangles/i, "Strangles"],
  [/eewt|eastern|western encephalo/i, "EEE/WEE/Tetanus"], [/potomac/i, "Potomac horse fever"], [/influenza/i, "Influenza"], [/rhino/i, "Rhino"], [/\bflu\b/i, "Flu"],
];
export const DEWORMERS: [RegExp, string][] = [
  [/ivermectin/i, "Ivermectin"], [/panacur|fenbendazole/i, "Fenbendazole (Panacur)"], [/moxidectin|quest/i, "Moxidectin (Quest)"], [/pyrantel|strongid/i, "Pyrantel (Strongid)"], [/equimax/i, "Equimax"],
];
export function parseCare(text: string, ctx: QContext): QuickResult {
  const h = pickHorses(text, ctx, { many: true, need: true });
  if (isFail(h)) return h;
  const money = findMoney(text);
  const next = findNextDue(money.rest, ctx.today);
  const dt = findDate(next.rest, ctx.today, "past");
  const rule = CARE_RULES.find((r) => r.re.test(text));
  if (!rule) return fail("unclear", "I couldn't tell what kind of care that was. Try like this:", { examples: EXAMPLES.slice(1, 5) });
  const ck = CARE_KINDS.find((k) => k.key === rule.kind)!;
  const date = dt.value ?? ctx.today;
  const product = rule.kind === "vaccine" ? (VACCINES.find(([re]) => re.test(text))?.[1] ?? null) : rule.kind === "deworm" ? (DEWORMERS.find(([re]) => re.test(text))?.[1] ?? null) : null;
  const notes: string[] = h.note ? [h.note] : [];
  const positiveWords = positiveCoggins(rule.kind, h.rest) ? text.trim() : null; // the horse's name is out of `rest`
  let nextDueOn: string | null = null, nextSource: CareDraft["nextSource"] = "none";
  if (next.value.date) {
    nextDueOn = next.value.date; nextSource = "said";
    if (nextDueOn <= date) { nextDueOn = null; nextSource = "none"; notes.push("The next due day is not after the visit day, so I left it off."); }
  } else if (!next.value.none && !positiveWords && rule.category && INTERVALS[rule.category]) {
    nextDueOn = rollNext(rule.category, date); nextSource = nextDueOn ? "default" : "none";
    if (nextDueOn) notes.push(`No next due day said. I used the usual: ${INTERVALS[rule.category]!.words}. Say "due in 3 months" to change it.`);
  }
  const n = h.horses.length;
  const total = /\b(total|altogether|in all|split|between them|for both|for all)\b/i.test(text);
  let centsEach: number | null = null, centsTotal: number | null = null;
  if (money.value != null) {
    if (total && n > 1) { centsTotal = money.value; centsEach = Math.floor(money.value / n); }
    else { centsEach = money.value; centsTotal = money.value * n; }
  }
  const title = product ? `${ck.label}: ${product}` : ck.label;
  const draft: CareDraft = {
    type: "care", horseIds: h.horses.map((x) => x.id), horseNames: h.horses.map(hDisplay), appKind: ck.key, area: ck.area, kindLabel: ck.label, title,
    date, product, nextDueOn, nextSource, centsEach, centsTotal, positiveWords,
  };
  if (dt.value && dt.value > ctx.today) notes.push("That day is still ahead. Records are for what already happened: use a reminder for what is coming.");
  return { ok: true, draft, notes };
}

