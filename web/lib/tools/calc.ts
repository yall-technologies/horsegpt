// Barn calculators: pure functions (no network), unit-tested in tests/unit/tools.test.mjs.
// Every number here is a standard, published rule of thumb. Sources are named next to each one.
// Results are estimates: the screens say so and point to the vet or the product label where it matters.
import { CM_PER_IN, IN_PER_HAND, KG_PER_LB, M3_PER_YD3, M_PER_FT } from "../units-system.ts";
import { HORSE_LB, TUBE_LB, type NumberRange } from "../read-number.ts";

const ok = (v: number) => Number.isFinite(v) && v > 0;
const zeroUp = (v: number) => Number.isFinite(v) && v >= 0;
const within = (v: number, r: NumberRange) => Number.isFinite(v) && v >= (r.min ?? 0) && v <= (r.max ?? Infinity);

/** What the tape, height and footing boxes can hold. */
export const TAPE_IN: NumberRange = { min: 30, max: 110 };
export const HEIGHT_IN: NumberRange = { min: 1, max: 120 };
export const ARENA_FT: NumberRange = { min: 1, max: 2000 };
export const DEPTH_IN: NumberRange = { min: 0.1, max: 36 };
export const DEPTH_CM: NumberRange = { min: 0.1, max: 90 };
export const DENSITY: NumberRange = { min: 0.1, max: 5 };

// ---- Weight tape -------------------------------------------------------------------------------------
// Heart girth and body length formula: weight (lb) = girth (in)² × length (in) ÷ 330.
// Body length is measured from the point of the shoulder to the point of the buttock.
// Source: Carroll CL, Huntington PJ. "Body condition scoring and weight estimation of horses."
// Equine Veterinary Journal 1988;20(1):41-45 (metric form: kg = girth cm² × length cm ÷ 11,880). The
// inch/pound form with 330 is the one US university extension services print (search "horse weight tape
// formula 330" on extension.psu.edu or extension.umn.edu). Adult horses only; not foals or young ponies.
export const WEIGHT_TAPE_DIVISOR = 330;
export function weightTapeLb(girthIn: number, lengthIn: number): number | null {
  if (!within(girthIn, TAPE_IN) || !within(lengthIn, TAPE_IN)) return null;
  return (girthIn * girthIn * lengthIn) / WEIGHT_TAPE_DIVISOR;
}
export const weightTapeFromCm = (girthCm: number, lengthCm: number) => weightTapeLb(girthCm / CM_PER_IN, lengthCm / CM_PER_IN);

// ---- Body condition score (Henneke 1-9) --------------------------------------------------------------
// Henneke DR, Potter GD, Kreider JL, Yeates BF. "Relationship between condition score, physical measurements
// and body fat percentage in mares." Equine Veterinary Journal 1983;15(4):371-372. Descriptions are our own
// plain-words summary of the six areas the scale looks at (neck, withers, loin, tailhead, ribs, behind the shoulder).
export const HENNEKE: { score: number; name: string; looks: string; advice: string }[] = [
  { score: 1, name: "Poor", looks: "Extremely thin. Spine, ribs, tailhead, hip and pin bones stick out. Bone structure of withers, shoulders and neck easy to see. No fat anywhere.", advice: "Call your vet today. A horse this thin needs a feeding plan made with a vet." },
  { score: 2, name: "Very thin", looks: "Thin, little fat over the spine. Ribs, tailhead, hip and pin bones stand out. Withers, shoulders and neck faintly show bone.", advice: "Talk to your vet about weight gain and rule out teeth, worms or illness." },
  { score: 3, name: "Thin", looks: "Fat about halfway up the spine bumps. Ribs easy to see with a little fat over them. Tailhead sticks out but single bones can't be seen. Hip bones rounded.", advice: "Add calories slowly and check teeth and worm control." },
  { score: 4, name: "Moderately thin", looks: "Slight ridge along the back. Faint outline of ribs. Some fat felt around the tailhead. Withers, shoulders and neck not obviously thin.", advice: "A little more feed or forage, then score again in a month." },
  { score: 5, name: "Moderate (ideal for most)", looks: "Back is level. Ribs can't be seen but are easy to feel. Fat around the tailhead feels spongy. Withers rounded, shoulders and neck blend smoothly into the body.", advice: "Keep doing what you're doing." },
  { score: 6, name: "Moderately fleshy", looks: "May have a slight crease down the back. Fat over the ribs feels spongy. Soft fat around the tailhead. Fat starting along the sides of the withers, behind the shoulders and along the neck.", advice: "Fine for many hard-working or breeding horses. Watch it doesn't creep up." },
  { score: 7, name: "Fleshy", looks: "May have a crease down the back. Single ribs can be felt, but with clear fat between them. Soft fat around the tailhead, along the withers, behind the shoulders and along the neck.", advice: "Cut back rich feed and add exercise. Ask your vet about the risk of laminitis." },
  { score: 8, name: "Fat", looks: "Crease down the back. Ribs hard to feel. Very soft fat around the tailhead. Withers and area behind the shoulders filled with fat. Neck noticeably thick. Fat on the inner thighs.", advice: "Talk to your vet: a weight-loss plan lowers the risk of laminitis and metabolic problems." },
  { score: 9, name: "Extremely fat", looks: "Obvious crease down the back. Patchy fat over the ribs. Bulging fat around the tailhead, along the withers, behind the shoulders and along the neck. Inner thighs may rub together. Flank filled in flush.", advice: "Call your vet. This is a serious health risk." },
];
export const hennekeFor = (score: number) => HENNEKE.find((h) => h.score === Math.round(score)) ?? null;

// ---- Feed per day ------------------------------------------------------------------------------------
// Forage (hay or pasture) at 1.5–2.5% of body weight a day as dry matter, never under about 1.5%.
// Source: National Research Council, Nutrient Requirements of Horses (6th rev. ed., 2007),
// https://nap.nationalacademies.org/catalog/11653/nutrient-requirements-of-horses-sixth-revised-edition
export const HAY_MIN_PCT = 1.5;
export const HAY_MAX_PCT = 2.5;
export function feedPerDay(weightLb: number, pct = 2): { min: number; max: number; chosen: number; perFeeding2: number; perFeeding3: number } | null {
  if (!within(weightLb, HORSE_LB) || !(pct >= 0.5 && pct <= 4)) return null;
  const chosen = (weightLb * pct) / 100;
  return { min: (weightLb * HAY_MIN_PCT) / 100, max: (weightLb * HAY_MAX_PCT) / 100, chosen, perFeeding2: chosen / 2, perFeeding3: chosen / 3 };
}

// ---- Water -------------------------------------------------------------------------------------------
// An idle adult horse drinks about 0.5–1 US gallon per 100 lb a day (5–10 gal for a 1,000 lb horse).
// Hot weather and hard work can double it or more; nursing mares need much more.
// Source: NRC 2007 (above), chapter on water.
export const WATER_GAL_PER_100LB = { low: 0.5, high: 1 } as const;
export type WaterLoad = "rest" | "hot_or_work" | "hard";
const WATER_FACTOR: Record<WaterLoad, number> = { rest: 1, hot_or_work: 1.5, hard: 2 };
export function waterGallons(weightLb: number, load: WaterLoad = "rest"): { low: number; high: number } | null {
  if (!within(weightLb, HORSE_LB)) return null;
  const f = WATER_FACTOR[load] ?? 1;
  return { low: (weightLb / 100) * WATER_GAL_PER_100LB.low * f, high: (weightLb / 100) * WATER_GAL_PER_100LB.high * f };
}
export const WATER_LB_PER_GAL = 8.34;

// ---- Dewormer dose -----------------------------------------------------------------------------------
// Paste tubes are labelled "one tube treats up to N lb" with a dial or ring marked in weight steps.
// We work out how many tubes and where to set the ring, rounding UP so the horse is never under-dosed
// (under-dosing helps worms become resistant). The product label always wins.
export function dewormerDose(weightLb: number, tubeTreatsLb: number, markStepLb?: number): {
  tubes: number; fullTubes: number; ringAt: number | null; setFor: number; fraction: number;
} | null {
  if (!within(weightLb, HORSE_LB) || !within(tubeTreatsLb, TUBE_LB)) return null;
  // Left out means the usual 250 lb marks. A step that was given but makes no sense gets no dose.
  if (markStepLb !== undefined && (!ok(markStepLb) || markStepLb > tubeTreatsLb)) return null;
  const step = markStepLb ?? 250;
  const setFor = Math.ceil(weightLb / step) * step;
  const fraction = setFor / tubeTreatsLb;
  const fullTubes = Math.floor(fraction + 1e-9);
  const rest = setFor - fullTubes * tubeTreatsLb;
  return { tubes: Math.ceil(fraction - 1e-9), fullTubes, ringAt: rest > 1e-9 ? rest : null, setFor, fraction };
}

// ---- Height ------------------------------------------------------------------------------------------
// 1 hand = 4 inches exactly; 15.2 hands = 15 hands 2 inches = 62 inches = 157.5 cm.
export function heightAll(inches: number): { inches: number; cm: number; hands: string } | null {
  if (!ok(inches) || inches > 120) return null;
  const r = Math.round(inches * 10) / 10;
  const whole = Math.round(inches);
  return { inches: r, cm: inches * CM_PER_IN, hands: `${Math.floor(whole / IN_PER_HAND)}.${whole % IN_PER_HAND}` };
}

// ---- Trailer and tow check ---------------------------------------------------------------------------
// Everything behind the truck must stay under the truck's towing rating (and the hitch's rating).
// Tongue weight: about 10–15% of the loaded trailer for a bumper pull, about 15–25% (pin weight) for a
// gooseneck or fifth wheel. That weight counts against the truck's payload.
// Source: NHTSA "Towing a Trailer: Being Equipped for Safety" (https://www.nhtsa.gov), and trailer makers' manuals.
export type Hitch = "bumper" | "gooseneck";
export function trailerCheck(i: {
  horses: number[]; trailerLb: number; tackLb: number; waterGal: number; otherLb: number; towRatingLb: number; hitch: Hitch;
}): { total: number; horsesLb: number; waterLb: number; spare: number; pctOfRating: number; status: "over" | "tight" | "ok"; tongueLow: number; tongueHigh: number } | null {
  // Anything missing or unreadable means no answer: a load is never checked with a part left out.
  if (!ok(i.towRatingLb) || !ok(i.trailerLb) || ![i.tackLb, i.waterGal, i.otherLb].every(zeroUp) || !i.horses.every((h) => within(h, HORSE_LB))) return null;
  const horsesLb = i.horses.reduce((a, b) => a + b, 0);
  const waterLb = i.waterGal * WATER_LB_PER_GAL;
  const total = horsesLb + i.trailerLb + i.tackLb + waterLb + i.otherLb;
  const pct = (total / i.towRatingLb) * 100;
  const [lo, hi] = i.hitch === "gooseneck" ? [0.15, 0.25] : [0.1, 0.15];
  return {
    total, horsesLb, waterLb, spare: i.towRatingLb - total, pctOfRating: pct,
    status: total > i.towRatingLb ? "over" : pct >= 90 ? "tight" : "ok",
    tongueLow: total * lo, tongueHigh: total * hi,
  };
}

// ---- Foaling date ------------------------------------------------------------------------------------
// Mares carry a foal about 340 days on average; anything from about 320 to 370 days is common.
// Source: NRC 2007 (above) and standard equine reproduction texts (e.g. McKinnon et al., Equine Reproduction, 2nd ed.).
export const GESTATION = { avg: 340, early: 320, late: 370 } as const;
function addDaysYmd(ymd: string, days: number): string {
  const [y = 0, m = 0, d = 0] = ymd.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  t.setUTCDate(t.getUTCDate() + days);
  return t.toISOString().slice(0, 10);
}
export const isYmdDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));
export function foalingDates(bredOn: string, lastBredOn?: string | null): { due: string; early: string; late: string; daysFrom: (today: string) => number } | null {
  if (!isYmdDate(bredOn)) return null;
  const last = lastBredOn && isYmdDate(lastBredOn) && lastBredOn >= bredOn ? lastBredOn : bredOn;
  return {
    due: addDaysYmd(last, GESTATION.avg), early: addDaysYmd(bredOn, GESTATION.early), late: addDaysYmd(last, GESTATION.late),
    daysFrom: (today: string) => Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${bredOn}T00:00:00Z`)) / 86400000),
  };
}

// ---- Arena footing volume ----------------------------------------------------------------------------
// Volume = length × width × depth. Weight = volume × density. Density depends on the material and how wet
// it is, so the screen lets you change it. Default 1.35 short tons per cubic yard (about 1.6 tonnes per m³)
// is a common figure for dry sand; ask your supplier for theirs.
export const DEFAULT_TONS_PER_YD3 = 1.35;
export const DEFAULT_TONNES_PER_M3 = 1.6;
export function footingUS(lengthFt: number, widthFt: number, depthIn: number, tonsPerYd3 = DEFAULT_TONS_PER_YD3): { yd3: number; tons: number; ft3: number } | null {
  if (!ok(lengthFt) || !ok(widthFt) || !ok(depthIn) || !ok(tonsPerYd3) || depthIn > 36) return null;
  const ft3 = lengthFt * widthFt * (depthIn / 12);
  const yd3 = ft3 / 27;
  return { ft3, yd3, tons: yd3 * tonsPerYd3 };
}
export function footingMetric(lengthM: number, widthM: number, depthCm: number, tonnesPerM3 = DEFAULT_TONNES_PER_M3): { m3: number; tonnes: number } | null {
  if (!ok(lengthM) || !ok(widthM) || !ok(depthCm) || !ok(tonnesPerM3) || depthCm > 90) return null;
  const m3 = lengthM * widthM * (depthCm / 100);
  return { m3, tonnes: m3 * tonnesPerM3 };
}
export const yd3ToM3 = (yd3: number) => yd3 * M3_PER_YD3;
export const ftToMeters = (ft: number) => ft * M_PER_FT;
export const lbToKgExact = (lb: number) => lb * KG_PER_LB;
