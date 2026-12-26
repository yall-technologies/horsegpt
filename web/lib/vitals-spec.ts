// The usual numbers for a resting horse, by age. What each means is explained at the top of vitals.ts, and where they come from in vitals-sources.ts.
export type VitalKey = "temp" | "pulse" | "resp" | "weight" | "bcs";

export type AgeGroup = "newborn" | "foal" | "yearling" | "adult";
export const AGE_GROUPS: { key: AgeGroup; label: string; words: string }[] = [
  { key: "newborn", label: "Newborn foal", words: "under about 1 week" },
  { key: "foal", label: "Foal", words: "1 week to 12 months" },
  { key: "yearling", label: "Yearling", words: "1 to 2 years old" },
  { key: "adult", label: "Adult", words: "2 years and older" },
];
export const isAgeGroup = (v: unknown): v is AgeGroup => v === "newborn" || v === "foal" || v === "yearling" || v === "adult";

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

const pickRange = (r: VitalRanges[VitalKey]) => ({ low: r.low, high: r.high, urgentLow: r.urgentLow, urgentHigh: r.urgentHigh });
/** The adult ranges Admin set. Without them, the ones above. */
export type VitalRanges = Record<VitalKey, Pick<Spec, "low" | "high" | "urgentLow" | "urgentHigh">>;

/** The spec for one vital at one age. */
export function vitalSpec(key: VitalKey, age: AgeGroup = "adult", ranges: VitalRanges = VITALS): Spec {
  return age === "adult" ? { ...VITALS[key], ...pickRange(ranges[key]) } : { ...VITALS[key], ...(YOUNG[age][key] ?? {}) };
}
