import type { Units } from "./ride-words.ts";

const FT_PER_M = 3.28084;
export type GpsQuality = "good" | "fair" | "poor" | "none";
export const GPS_WORD: Record<GpsQuality, string> = { good: "Good", fair: "Fair", poor: "Poor", none: "Looking" };

/** accuracyM null: no reading yet, or none for a while. */
export function gpsQuality(accuracyM: number | null, goodM: number, poorM: number): GpsQuality {
  if (accuracyM === null) return "none";
  return accuracyM <= goodM ? "good" : accuracyM <= poorM ? "fair" : "poor";
}
export const withinWords = (m: number, units: Units) => (units === "metric" ? `${Math.round(m)} m` : `${Math.round(m * FT_PER_M)} ft`);
