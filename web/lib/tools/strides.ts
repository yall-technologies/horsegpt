// Course walk: how many canter strides fit between two fences or markers. Pure, unit-tested.
// Standard US hunter/jumper figures: a horse's working canter stride is about 12 ft, and the horse lands
// about 6 ft past the first fence and takes off about 6 ft before the next, so n strides need about
// 12 × n + 12 ft (one stride 24 ft, two 36 ft, three 48 ft, four 60 ft, five 72 ft).
// Ponies: shorter strides by size. Landing plus take-off is counted as one stride length for them too.
// Source: the USHJA/USEF hunter course-design distance charts (usef.org, ushja.org), widely reprinted.
import { M_PER_FT } from "../units.ts";
import type { NumberRange } from "../read-number.ts";

/** What the course walk boxes can hold, in feet (steps are a count). */
export const DISTANCE_FT: NumberRange = { min: 1, max: 400 };
export const WALK_STEPS: NumberRange = { min: 1, max: 400, whole: true };
export const STEP_FT: NumberRange = { min: 0.5, max: 10 };

export type StrideSize = "horse" | "large_pony" | "medium_pony" | "small_pony";
export const STRIDE_FT: Record<StrideSize, { stride: number; label: string }> = {
  horse: { stride: 12, label: "Horse (12 ft stride)" },
  large_pony: { stride: 11, label: "Large pony (about 11 ft)" },
  medium_pony: { stride: 10, label: "Medium pony (about 10 ft)" },
  small_pony: { stride: 9, label: "Small pony (about 9 ft)" },
};
/** Landing + take-off, in feet: 6 + 6 for a horse; one stride length for ponies. */
export const landTakeoffFt = (size: StrideSize) => (size === "horse" ? 12 : STRIDE_FT[size].stride);

/** Distance in feet from walking steps of a given length. */
export const stepsToFeet = (steps: number, stepFt: number) => steps * stepFt;

export type StrideFit = "right" | "short" | "long" | "between" | "too_close" | "too_far";
export type StrideAnswer = {
  strides: number; idealFt: number; diffFt: number; fit: StrideFit; words: string;
  table: { strides: number; ft: number }[];
};

/** Distance → strides. Distances within 1.5 ft of the standard ride "right"; off by half a stride, "between". */
export function strideCount(distanceFt: number, size: StrideSize = "horse"): StrideAnswer | null {
  if (!Number.isFinite(distanceFt) || distanceFt <= 0 || distanceFt > 400) return null;
  const s = STRIDE_FT[size].stride;
  const lt = landTakeoffFt(size);
  const table = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({ strides: n, ft: s * n + lt }));
  const raw = (distanceFt - lt) / s;
  if (raw < 0.6) {
    return { strides: 0, idealFt: lt + s, diffFt: distanceFt - (lt + s), fit: "too_close", table,
      words: raw < 0.25 ? "Too close for a stride: this rides as a bounce (land and take off again) or is unsafe. Check the measurement." : "Too short for a comfortable one-stride. Check the measurement or move the fence." };
  }
  if (raw > 12) return { strides: Math.round(raw), idealFt: s * Math.round(raw) + lt, diffFt: 0, fit: "too_far", table, words: "That's a long way: ride it as a bending line or a long approach, not a set number of strides." };
  const n = Math.max(1, Math.round(raw));
  const ideal = s * n + lt;
  const diff = distanceFt - ideal;
  const half = s / 2;
  let fit: StrideFit;
  let words: string;
  if (Math.abs(diff) <= 1.5) { fit = "right"; words = `Rides as a normal ${n}-stride.`; }
  else if (Math.abs(diff) >= half - 1) { fit = "between"; words = `In between: a long ${diff > 0 ? n : n - 1}-stride or a short ${diff > 0 ? n + 1 : n}-stride. Decide before you start the line.`; }
  else if (diff < 0) { fit = "short"; words = `A short ${n}-stride (${Math.abs(diff).toFixed(1)} ft tight). Come in a bit quieter and keep the stride shorter.`; }
  else { fit = "long"; words = `A long ${n}-stride (${diff.toFixed(1)} ft extra). Come in with more pace and let the stride open up.`; }
  return { strides: n, idealFt: ideal, diffFt: diff, fit, words, table };
}
export const metersToFeet = (m: number) => m / M_PER_FT;
