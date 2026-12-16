// Units system for Tools (one switch: US or metric). The per-measure units for barn/riding screens are in lib/units.ts.
// Units: US (pounds, miles, feet, inches, hands) or metric (kilograms, kilometres, metres, centimetres).
// Pure helpers that any screen can import (server or browser). The member's choice is saved through
// rpc("settings_set", { p: { units } }) and mirrored in the "hg_units" cookie so pages render in it at once.
// Conversion factors are the exact international definitions (1 lb = 0.45359237 kg, 1 in = 2.54 cm,
// 1 mile = 1609.344 m, 1 hand = 4 in), as in NIST Handbook 44, Appendix C: https://www.nist.gov

export type Units = "us" | "metric";
export const UNITS_COOKIE = "hg_units";
export const isUnits = (v: unknown): v is Units => v === "us" || v === "metric";
export const unitsOr = (v: unknown, fallback: Units = "us"): Units => (isUnits(v) ? v : fallback);

export const KG_PER_LB = 0.45359237;
export const CM_PER_IN = 2.54;
export const M_PER_FT = 0.3048;
export const M_PER_MILE = 1609.344;
export const IN_PER_HAND = 4;
export const L_PER_GAL = 3.785411784; // US gallon
export const M3_PER_YD3 = 0.764554857984;
export const KG_PER_SHORT_TON = 907.18474;

export const lbToKg = (lb: number) => lb * KG_PER_LB;
export const kgToLb = (kg: number) => kg / KG_PER_LB;
export const inToCm = (inch: number) => inch * CM_PER_IN;
export const cmToIn = (cm: number) => cm / CM_PER_IN;
export const ftToM = (ft: number) => ft * M_PER_FT;
export const mToFt = (m: number) => m / M_PER_FT;
export const galToL = (gal: number) => gal * L_PER_GAL;
export const lToGal = (l: number) => l / L_PER_GAL;

/** Rounds to n places and drops trailing zeros: 12.50 -> "12.5". Uses thousands commas. */
export function num(v: number, places = 0): string {
  if (!Number.isFinite(v)) return "–";
  return v.toLocaleString("en-US", { maximumFractionDigits: places, minimumFractionDigits: 0 });
}

/** Hands are written hands.inches: 15.2 means 15 hands 2 inches (62 in). The digit after the dot is 0-3. */
export function handsToInches(hands: number): number | null {
  if (!Number.isFinite(hands) || hands <= 0) return null;
  const whole = Math.floor(hands + 1e-9);
  const extra = Math.round((hands - whole) * 10);
  if (extra < 0 || extra > 3) return null;
  return whole * IN_PER_HAND + extra;
}
/** Parses "15.2", "15.2 hh", "15" into inches. Null if the inch digit isn't 0-3. */
export function parseHands(text: string): number | null {
  const m = /^\s*(\d{1,2})(?:\.(\d))?\s*(?:h|hh|hands?)?\s*$/i.exec(text);
  if (!m) return null;
  const extra = m[2] ? Number(m[2]) : 0;
  if (extra > 3) return null;
  return Number(m[1]) * IN_PER_HAND + extra;
}
/** Inches to hands notation, e.g. 62 -> "15.2". Rounds to the nearest inch. */
export function inchesToHands(inches: number): string {
  const r = Math.round(inches);
  return `${Math.floor(r / IN_PER_HAND)}.${r % IN_PER_HAND}`;
}

export function formatWeight(lb: number, units: Units, places = 0): string {
  return units === "metric" ? `${num(lbToKg(lb), places)} kg` : `${num(lb, places)} lb`;
}
export function formatWeightKg(kg: number, units: Units, places = 0): string {
  return formatWeight(kgToLb(kg), units, places);
}
export function formatDistance(meters: number, units: Units, places = 1): string {
  if (units === "metric") return meters >= 1000 ? `${num(meters / 1000, places)} km` : `${num(meters, 0)} m`;
  const miles = meters / M_PER_MILE;
  return miles >= 0.1 ? `${num(miles, places)} mi` : `${num(mToFt(meters), 0)} ft`;
}
/** Short lengths (fences, arena sides): feet or metres. */
export function formatLength(meters: number, units: Units, places = 1): string {
  return units === "metric" ? `${num(meters, places)} m` : `${num(mToFt(meters), places)} ft`;
}
export function formatSpeed(mps: number, units: Units, places = 1): string {
  return units === "metric" ? `${num(mps * 3.6, places)} km/h` : `${num((mps * 3600) / M_PER_MILE, places)} mph`;
}
/** Height at the withers: hands (and inches) for US, centimetres for metric, with the other in brackets. */
export function formatHeight(inches: number, units: Units): string {
  const hands = `${inchesToHands(inches)} hands`;
  const cm = `${num(inToCm(inches), 0)} cm`;
  return units === "metric" ? `${cm} (${hands})` : `${hands} (${num(inches, 0)} in, ${cm})`;
}
export function formatVolumeL(liters: number, units: Units, places = 1): string {
  return units === "metric" ? `${num(liters, places)} litres` : `${num(lToGal(liters), places)} gallons`;
}

/** Labels for inputs. */
export const weightUnit = (u: Units) => (u === "metric" ? "kg" : "lb");
export const lengthUnit = (u: Units) => (u === "metric" ? "m" : "ft");
export const smallLengthUnit = (u: Units) => (u === "metric" ? "cm" : "in");
export const unitsLabel = (u: Units) => (u === "metric" ? "Metric (kg, km, m, cm)" : "US (lb, miles, feet, hands)");
