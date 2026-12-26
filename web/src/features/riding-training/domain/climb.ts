import type { Pt } from "./track-math.ts";

/** Phones wobble a few metres in height standing still, so a rise counts only once it passes this. */
const RISE_M = 5;

/** Metres climbed, or null when the phone gave no heights. */
export function climbOf(pts: readonly Pt[]): number | null {
  const heights = pts.map((p) => p[3]).filter((h): h is number => h !== undefined);
  const first = heights[0];
  if (first === undefined) return null;
  let low = first, climbed = 0;
  for (const h of heights) {
    if (h - low >= RISE_M) { climbed += h - low; low = h; } else if (h < low) low = h;
  }
  return Math.round(climbed);
}
