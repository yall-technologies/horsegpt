// Body weight from a tape. Pure, unit-tested in tests/unit/tools-weight.test.mjs. Inches in, pounds out.
import { CM_PER_IN } from "../../../../lib/units-system.ts";
import { positive } from "./shared.ts";

const TAPE = { min: 30, max: 110 };
const inTape = (...v: number[]) => v.every((x) => positive(x) && x >= TAPE.min && x <= TAPE.max);

// The two-measurement formula: girth (in) x girth x length (in) / 330. Carroll CL, Huntington PJ, Equine Veterinary Journal 1988;20(1):41-45,
// printed in this form by the University of Arkansas Extension (estimating_weight.pdf). Adult horses only.
export const WEIGHT_TAPE_DIVISOR = 330;
export function weightTapeLb(girthIn: number, lengthIn: number): number | null {
  return inTape(girthIn, lengthIn) ? (girthIn * girthIn * lengthIn) / WEIGHT_TAPE_DIVISOR : null;
}
export const weightTapeFromCm = (girthCm: number, lengthCm: number) => weightTapeLb(girthCm / CM_PER_IN, lengthCm / CM_PER_IN);

// The four-measurement formulas by type, and the ideal weight beside each: University of Minnesota Extension, "Estimating horse bodyweight"
// (extension.umn.edu/horse-health/estimating-horse-bodyweight). Made from horses 3 years and older.
export type HorseType = "stock" | "arabian" | "pony" | "thoroughbred" | "warmblood" | "draft";
export const HORSE_TYPES: { key: HorseType; label: string }[] = [
  { key: "stock", label: "Stock horse (Quarter Horse, Paint, Appaloosa)" }, { key: "arabian", label: "Arabian" }, { key: "pony", label: "Pony" },
  { key: "thoroughbred", label: "Thoroughbred" }, { key: "warmblood", label: "Warmblood" }, { key: "draft", label: "Draft horse" },
];
export type Measures = { girth: number; length: number; height: number; neck: number };

type Power = { times: number; girth: number; length: number; height: number; neck: number };
type Straight = { height: number; length: number; less: number };
const LIGHT: Power = { times: 1, girth: 1.486, length: 0.554, height: 0.599, neck: 0.173 };
const HEAVY: Power = { times: 25.09, girth: 1.528, length: 0.574, height: 0.246, neck: 0.261 };
const THOROUGHBRED = { girth: 27.15628, neck: 9.210477, length: 8.505886, less: 1790.68 };
const FORMULA: Record<Exclude<HorseType, "thoroughbred">, { by: Power; over: number }> = {
  stock: { by: LIGHT, over: 114 }, arabian: { by: LIGHT, over: 119 }, pony: { by: LIGHT, over: 119 },
  warmblood: { by: HEAVY, over: 1209 }, draft: { by: HEAVY, over: 1181 },
};
const IDEAL: Record<HorseType, Straight> = {
  stock: { height: 15.58, length: 23.52, less: 1269 }, arabian: { height: 15.58, length: 23.52, less: 1344 }, pony: { height: 15.58, length: 23.52, less: 1333 },
  warmblood: { height: 27.55, length: 25.98, less: 2235 }, draft: { height: 27.55, length: 25.98, less: 2092 },
  thoroughbred: { height: 23.75553796, length: 10.69073808, less: 1073.380132 },
};
const NECK = { min: 15, max: 80 };

/** Weight and ideal weight for a type of horse from four measurements. Null when a measurement looks wrong. */
export function weightByType(type: HorseType, m: Measures): { lb: number; idealLb: number } | null {
  if (!inTape(m.girth, m.length, m.height) || !(m.neck >= NECK.min && m.neck <= NECK.max)) return null;
  const i = IDEAL[type];
  const idealLb = i.height * m.height + i.length * m.length - i.less;
  let lb: number;
  if (type === "thoroughbred") {
    lb = THOROUGHBRED.girth * m.girth + THOROUGHBRED.neck * m.neck + THOROUGHBRED.length * m.length - THOROUGHBRED.less;
  } else {
    const { by, over } = FORMULA[type];
    lb = (by.times * m.girth ** by.girth * m.length ** by.length * m.height ** by.height * m.neck ** by.neck) / over;
  }
  return lb > 0 && idealLb > 0 ? { lb, idealLb } : null;
}

// Foals: (girth in inches - 25) / 0.07 = pounds; from day 28 to day 90 add 10% (EquiSearch, "How to estimate a foal's weight"). Two extension
// pages print the same formula as kilograms, which would put a newborn with a 32 in girth at 220 lb: pounds is the unit that fits.
const FOAL = { less: 25, over: 0.07, olderFrom: 28, olderTimes: 1.1, lastDay: 90, maxGirth: 60 };
export const FOAL_LAST_DAY = FOAL.lastDay;
export function foalWeightLb(girthIn: number, ageDays: number): number | null {
  if (!positive(girthIn) || girthIn <= FOAL.less || girthIn > FOAL.maxGirth || !(ageDays >= 0 && ageDays <= FOAL.lastDay)) return null;
  const lb = (girthIn - FOAL.less) / FOAL.over;
  return ageDays >= FOAL.olderFrom ? lb * FOAL.olderTimes : lb;
}
