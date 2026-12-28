import { MS_PER_SECOND } from "../../../core/config/units.ts";
import { MPS_TO_KMH, MPS_TO_MPH, clock, distWords, minutesWords, speedWords, type Units } from "./ride-words.ts";
import type { CompareKind } from "./compare.ts";

// Climb, weather, start time and compared numbers in the member's units and plain words.

const FEET_PER_M = 3.28084;
const F_PER_C = 1.8;
const F_AT_ZERO_C = 32;

export const climbWords = (m: number, u: Units) => (u === "metric" ? `${Math.round(m)} m` : `${Math.round(m * FEET_PER_M)} ft`);
export function weatherWords(w: { temp_c: number; wind_mps: number; words: string }, u: Units): string {
  const temp = u === "metric" ? `${Math.round(w.temp_c)}°C` : `${Math.round(w.temp_c * F_PER_C + F_AT_ZERO_C)}°F`;
  const wind = u === "metric" ? `${Math.round(w.wind_mps * MPS_TO_KMH)} km/h` : `${Math.round(w.wind_mps * MPS_TO_MPH)} mph`;
  return `${w.words}, ${temp}, wind ${wind}`;
}
export const startWords = (iso: string, tz: string) => new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(new Date(iso));

export function compareWords(kind: CompareKind, v: number | null, u: Units): string {
  if (v === null) return "Not recorded";
  if (kind === "distance") return distWords(v, u);
  if (kind === "minutes") return minutesWords(v);
  if (kind === "speed") return speedWords(v, u);
  if (kind === "seconds") return clock(v * MS_PER_SECOND);
  return climbWords(v, u);
}
