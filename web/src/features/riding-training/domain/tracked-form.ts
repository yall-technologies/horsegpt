import type { Pt } from "./track-math.ts";

/** What the phone sends when a ride is saved: one part for each time the rider changed horses. */
export type SentLeg = { horses: string[]; activeMs: number; points: Pt[]; breaks: number[]; beats: [number, number][] };
export type TrackedRide = { clientRef: string; routeId: string | null; accuracyM: number | null; legs: SentLeg[] };

const MOST_LEGS = 60;
const MOST_HORSES = 6;
const MIN_BPM = 15, MAX_BPM = 300;
const MOST_BEATS = 5000;

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/** Parts from the phone, with anything that isn't usable left out. Points are checked where they are saved. */
export function cleanLegs(v: unknown): SentLeg[] {
  return (list(v) as (Partial<SentLeg> | null)[]).slice(0, MOST_LEGS).flatMap((l) => (l && typeof l === "object" ? [{
    horses: [...new Set(list(l.horses).filter((h): h is string => typeof h === "string" && h !== ""))].slice(0, MOST_HORSES),
    activeMs: Math.max(0, Number(l.activeMs) || 0),
    points: list(l.points) as Pt[],
    breaks: list(l.breaks).map(Number).filter((n) => Number.isInteger(n) && n > 0),
    beats: (list(l.beats) as [number, number][]).filter((b) => Array.isArray(b) && Number.isFinite(b[0]) && b[1] >= MIN_BPM && b[1] <= MAX_BPM).map(([t, b]): [number, number] => [Math.round(t), Math.round(b)]).slice(0, MOST_BEATS),
  }] : []));
}
