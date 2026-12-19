// Units for every screen: weight (lb/kg), height (hands/cm), distance (miles/km), temperature (F/C).
// Pure maths and formatting, no app imports (unit-tested in tests/unit/units.test.mjs).
// Data is stored in one unit (pounds, inches, miles, Fahrenheit) and shown in the member's choice.

export type WeightUnit = "lb" | "kg";
export type HeightUnit = "hh" | "cm";
export type DistanceUnit = "mi" | "km";
export type TempUnit = "F" | "C";
export type Units = { weight: WeightUnit; height: HeightUnit; distance: DistanceUnit; temp: TempUnit };

export const US_UNITS: Units = { weight: "lb", height: "hh", distance: "mi", temp: "F" };
export const METRIC_UNITS: Units = { weight: "kg", height: "cm", distance: "km", temp: "C" };

export const LB_PER_KG = 2.2046226218;
export const CM_PER_INCH = 2.54;
export const KM_PER_MILE = 1.609344;
export const M_PER_FT = 0.3048;

export function asUnits(v: Partial<Record<keyof Units, string | null | undefined>> | null | undefined): Units {
  return {
    weight: v?.weight === "kg" ? "kg" : "lb",
    height: v?.height === "cm" ? "cm" : "hh",
    distance: v?.distance === "km" ? "km" : "mi",
    temp: v?.temp === "C" ? "C" : "F",
  };
}

const round = (n: number, dp = 0) => { const f = 10 ** dp; return Math.round(n * f) / f; };
const num = (n: number, dp = 0) => round(n, dp).toLocaleString("en-US", { maximumFractionDigits: dp });

// ---- conversions ----
export const lbToKg = (lb: number) => lb / LB_PER_KG;
export const kgToLb = (kg: number) => kg * LB_PER_KG;
export const fToC = (f: number) => ((f - 32) * 5) / 9;
export const cToF = (c: number) => (c * 9) / 5 + 32;
export const miToKm = (mi: number) => mi * KM_PER_MILE;
export const kmToMi = (km: number) => km / KM_PER_MILE;
export const ftToM = (ft: number) => ft * M_PER_FT;
export const mToFt = (m: number) => m / M_PER_FT;

/** Hands notation (15.2 = 15 hands 2 inches) to inches. The digit after the point is inches (0-3), not a decimal. */
export function handsToInches(hands: number | string): number | null {
  const s = String(hands).trim();
  const m = /^(\d{1,2})(?:\.(\d))?$/.exec(s);
  if (!m) return null;
  const inches = Number(m[2] ?? 0);
  if (inches > 3) return null;
  return Number(m[1]) * 4 + inches;
}
/** Inches to hands notation, rounded to the nearest inch: 62 -> "15.2". */
export function inchesToHands(inches: number): string {
  const total = Math.round(inches);
  return `${Math.floor(total / 4)}.${total % 4}`;
}

// ---- formatting from the stored unit ----
export function formatWeight(lb: number, u: WeightUnit): string {
  const v = u === "kg" ? lbToKg(lb) : lb;
  return `${num(v, v < 10 && v % 1 ? 1 : 0)} ${u}`;
}
export function formatHeight(inches: number, u: HeightUnit): string {
  return u === "cm" ? `${num(inches * CM_PER_INCH)} cm` : `${inchesToHands(inches)} hh`;
}
export function formatDistance(miles: number, u: DistanceUnit): string {
  const v = u === "km" ? miToKm(miles) : miles;
  return `${num(v, v < 10 ? 1 : 0)} ${u}`;
}
export function formatTemp(f: number, u: TempUnit): string {
  return u === "C" ? `${num(fToC(f), 1)} °C` : `${num(f, f % 1 ? 1 : 0)} °F`;
}
/** Short arena lengths (feet stored): "90 ft" or "27.4 m". */
export function formatLength(ft: number, u: "ft" | "m"): string {
  return u === "m" ? `${num(ftToM(ft), 1)} m` : `${num(ft, ft < 20 ? 1 : 0)} ft`;
}

// ---- reading numbers typed in free text ("1,150 lb", "99.8 °F", "15.2 hh", "12 miles") ----
type Hit = { kind: "weight" | "height" | "distance" | "temp"; value: number; unit: string; text: string };

const NUM = String.raw`(-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|-?\d+(?:\.\d+)?)`;
const PATTERNS: [Hit["kind"], string, RegExp][] = [
  ["temp", "F", new RegExp(`${NUM}\\s*(?:°\\s*F|degrees?\\s*F(?:ahrenheit)?|°(?![CF]))(?![a-z])`, "gi")],
  ["temp", "C", new RegExp(`${NUM}\\s*(?:°\\s*C|degrees?\\s*C(?:elsius)?)(?![a-z])`, "gi")],
  ["weight", "lb", new RegExp(`${NUM}\\s*(?:lbs?|pounds?)(?![a-z])`, "gi")],
  ["weight", "kg", new RegExp(`${NUM}\\s*(?:kgs?|kilos?|kilograms?)(?![a-z])`, "gi")],
  ["height", "hh", new RegExp(`(\\d{1,2}(?:\\.[0-3])?)\\s*(?:hh|hands?)(?![a-z])`, "gi")],
  ["height", "cm", new RegExp(`${NUM}\\s*(?:cm|centimet(?:er|re)s?)(?![a-z])`, "gi")],
  ["distance", "mi", new RegExp(`${NUM}\\s*(?:mi|miles?)(?![a-z])`, "gi")],
  ["distance", "km", new RegExp(`${NUM}\\s*(?:km|kilomet(?:er|re)s?)(?![a-z])`, "gi")],
];

/** Every measurement found in a piece of free text. */
export function findMeasurements(text: string): Hit[] {
  const out: (Hit & { at: number })[] = [];
  for (const [kind, unit, re] of PATTERNS) {
    re.lastIndex = 0;
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const at = m.index;
      if (out.some((o) => at < o.at + o.text.length && o.at < at + m![0].length)) continue;
      out.push({ kind, unit, value: Number((m[1] ?? "").replace(/,/g, "")), text: m[0], at });
    }
  }
  return out.sort((a, b) => a.at - b.at).map((h) => ({ kind: h.kind, value: h.value, unit: h.unit, text: h.text }));
}

function convertHit(h: Hit, u: Units): string | null {
  switch (h.kind) {
    case "temp": {
      if (h.unit === u.temp) return null;
      return h.unit === "F" ? formatTemp(h.value, "C") : formatTemp(cToF(h.value), "F");
    }
    case "weight": {
      if (h.unit === u.weight) return null;
      return h.unit === "lb" ? formatWeight(h.value, "kg") : formatWeight(kgToLb(h.value), "lb");
    }
    case "height": {
      if (h.unit === u.height) return null;
      if (h.unit === "hh") { const i = handsToInches(h.value); return i == null ? null : formatHeight(i, "cm"); }
      return formatHeight(h.value / CM_PER_INCH, "hh");
    }
    case "distance": {
      if (h.unit === u.distance) return null;
      return h.unit === "mi" ? formatDistance(h.value, "km") : formatDistance(kmToMi(h.value), "mi");
    }
  }
}

/** Rewrite the measurements in free text into the member's units: "1,150 lb" -> "522 kg" for a kg member. */
export function convertText(text: string, u: Units): string {
  if (!text) return text;
  let out = text;
  for (const h of findMeasurements(text)) {
    const to = convertHit(h, u);
    if (to) out = out.replace(h.text, to);
  }
  return out;
}

export const UNIT_LABELS = {
  weight: { lb: "Pounds (lb)", kg: "Kilograms (kg)" },
  height: { hh: "Hands (hh)", cm: "Centimetres (cm)" },
  distance: { mi: "Miles", km: "Kilometres" },
  temp: { F: "Fahrenheit (°F)", C: "Celsius (°C)" },
} as const;
