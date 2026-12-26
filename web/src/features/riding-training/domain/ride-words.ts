import { ISO_DATE_CHARS, MS_PER_SECOND } from "../../../core/config/units.ts";
import { DAYS_PER_WEEK, M_PER_KM, MINUTES_PER_HOUR, SEC_PER_HOUR, SEC_PER_MINUTE } from "./measures.ts";

const TWO_DECIMALS_UNDER_M = 10_000;
const TWO_DECIMALS_UNDER_MI = 10;
export const RUN_DECIMALS = 3;

// Units, distances, speeds, times and dates in plain words.

export type Units = "us" | "metric";

// ---- words and numbers ------------------------------------------------------

export const M_PER_MILE = 1609.344; // exact, international mile
export const MPS_TO_MPH = SEC_PER_HOUR / M_PER_MILE;
export const MPS_TO_KMH = 3.6;

export function distWords(m: number | null | undefined, u: Units = "us"): string {
  const v = Number(m ?? 0);
  if (u === "metric") return v < M_PER_KM ? `${Math.round(v)} m` : `${(v / M_PER_KM).toFixed(v < TWO_DECIMALS_UNDER_M ? 2 : 1)} km`;
  const mi = v / M_PER_MILE;
  return `${mi.toFixed(mi < TWO_DECIMALS_UNDER_MI ? 2 : 1)} mi`;
}
export function speedWords(mps: number | null | undefined, u: Units = "us"): string {
  const v = Number(mps ?? 0);
  return u === "metric" ? `${(v * MPS_TO_KMH).toFixed(1)} km/h` : `${(v * MPS_TO_MPH).toFixed(1)} mph`;
}
export const distUnit = (u: Units) => (u === "metric" ? "km" : "miles");
/** A distance typed by the member (miles or km) in metres. */
export const toMetres = (n: number, u: Units) => (u === "metric" ? n * M_PER_KM : n * M_PER_MILE);
export const fromMetres = (m: number, u: Units) => (u === "metric" ? m / M_PER_KM : m / M_PER_MILE);

/** 1:05:09 or 5:09 */
export function clock(ms: number): string {
  const t = Math.max(0, Math.floor(ms / MS_PER_SECOND));
  const h = Math.floor(t / SEC_PER_HOUR), m = Math.floor((t % SEC_PER_HOUR) / SEC_PER_MINUTE), s = t % SEC_PER_MINUTE;
  return h ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}` : `${m}:${String(s).padStart(2, "0")}`;
}
export function minutesWords(min: number | null | undefined): string {
  const v = Math.round(Number(min ?? 0));
  if (v < MINUTES_PER_HOUR) return `${v} min`;
  const h = Math.floor(v / MINUTES_PER_HOUR), m = v % MINUTES_PER_HOUR;
  return m ? `${h} h ${m} min` : `${h} h`;
}
/** Run time like 15.234 s */
export const runWords = (ms: number | null | undefined) => (ms == null ? "" : `${(ms / MS_PER_SECOND).toFixed(RUN_DECIMALS)} s`);

// ---- dates (YYYY-MM-DD, no time zone maths) ----------------------------------

const D = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
const Y = (d: Date) => d.toISOString().slice(0, ISO_DATE_CHARS);
export const ymdAdd = (ymd: string, n: number) => { const d = D(ymd); d.setUTCDate(d.getUTCDate() + n); return Y(d); };
/** Monday of that week (weeks run Monday to Sunday, like Postgres date_trunc('week')). */
export const mondayOf = (ymd: string) => ymdAdd(ymd, -((D(ymd).getUTCDay() + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK));
