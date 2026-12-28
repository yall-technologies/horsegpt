// Course walk: how many canter strides fit between two fences, and how far apart to set ground poles. Pure, unit-tested.
// A horse lands about 6 ft past the first fence and takes off about 6 ft before the next, so n strides need 12 x n + 12 ft (USHJA course
// distances: 24, 36, 48, 60, 72). Ponies keep about the same 12 ft for landing and take-off with a shorter stride (Ohio 4-H over fences
// guidelines: small 9 ft, medium 10, large 11). Every number is an Admin setting.
import { M_PER_FT } from "../../../../lib/units-system.ts";
import { TOOLS_DEFAULTS, type PoleGait, type StrideSize, type ToolsRules } from "../config/tools-defaults.ts";
import { positive } from "./shared.ts";

export type { StrideSize };
type StrideRules = ToolsRules["strides"];
const SIZE_NAMES: Record<StrideSize, string> = { horse: "Horse", large_pony: "Large pony", medium_pony: "Medium pony", small_pony: "Small pony" };
export const STRIDE_SIZES = Object.keys(SIZE_NAMES) as StrideSize[];
export const sizeName = (size: StrideSize) => SIZE_NAMES[size];

export type StrideFit = "right" | "short" | "long" | "between" | "too_close" | "too_far";
export type StrideAnswer = { strides: number; idealFt: number; diffFt: number; fit: StrideFit; words: string; table: { strides: number; ft: number }[] };

const FURTHEST_FT = 400;
const TABLE_ROWS = 8;
const LINE = { shortest: 0.6, bounce: 0.25, longest: 12 };

/** The standard distance for each number of strides. */
export const strideTable = (size: StrideSize, rules: StrideRules = TOOLS_DEFAULTS.strides) =>
  Array.from({ length: TABLE_ROWS }, (_, i) => ({ strides: i + 1, ft: rules.ft[size] * (i + 1) + rules.landTakeoffFt }));

const inFeet = (ft: number) => `${ft.toFixed(1)} ft`;

/** Distance to strides: close to the standard rides "right"; off by about half a stride is "between". `length` writes a gap in the member's units. */
export function strideCount(distanceFt: number, size: StrideSize = "horse", rules: StrideRules = TOOLS_DEFAULTS.strides, length: (ft: number) => string = inFeet): StrideAnswer | null {
  if (!positive(distanceFt) || distanceFt > FURTHEST_FT) return null;
  const stride = rules.ft[size], room = rules.landTakeoffFt;
  const table = strideTable(size, rules);
  const raw = (distanceFt - room) / stride;
  if (raw < LINE.shortest) {
    return {
      strides: 0, idealFt: room + stride, diffFt: distanceFt - (room + stride), fit: "too_close", table,
      words: raw < LINE.bounce ? "Too close for a stride: this rides as a bounce (land and take off again) or is unsafe. Check the measurement." : "Too short for a comfortable one-stride. Check the measurement or move the fence.",
    };
  }
  const n = Math.max(1, Math.round(raw));
  const idealFt = stride * n + room;
  if (raw > LINE.longest) return { strides: n, idealFt, diffFt: 0, fit: "too_far", table, words: "That's a long way: ride it as a bending line or a long approach, not a set number of strides." };
  const diffFt = distanceFt - idealFt;
  const off = Math.abs(diffFt);
  const say = (fit: StrideFit, words: string): StrideAnswer => ({ strides: n, idealFt, diffFt, fit, words, table });
  if (off <= rules.closeFt) return say("right", `Rides as a normal ${n}-stride.`);
  if (off >= stride / 2 - 1) {
    // Short of a one-stride there is no "long zero" to offer.
    if (diffFt < 0 && n === 1) return say("short", `A very short one-stride (${length(off)} tight). Move the fence out if you can.`);
    return say("between", `In between: a long ${diffFt > 0 ? n : n - 1}-stride or a short ${diffFt > 0 ? n + 1 : n}-stride. Decide before you start the line.`);
  }
  return diffFt < 0
    ? say("short", `A short ${n}-stride (${length(off)} tight). Come in a bit quieter and keep the stride shorter.`)
    : say("long", `A long ${n}-stride (${length(off)} extra). Come in with more pace and let the stride open up.`);
}
export const metersToFeet = (m: number) => m / M_PER_FT;

/** Ground poles in a row at a gait: how far apart, and how much room the row takes. Ponies scale with their canter stride. */
export function groundPoles(gait: PoleGait, count: number, size: StrideSize = "horse", rules: Pick<ToolsRules, "poles" | "strides"> = TOOLS_DEFAULTS) {
  if (!Number.isInteger(count) || count < 2 || count > POLES_MOST) return null;
  const scale = rules.strides.ft[size] / rules.strides.ft.horse;
  const low = rules.poles[gait].low * scale, high = rules.poles[gait].high * scale;
  return { low, high, rowLow: low * (count - 1), rowHigh: high * (count - 1) };
}
export const POLES_MOST = 20;
