import { M_PER_MILE, ymdAdd, type Units } from "./ride-words.ts";
import { M_PER_KM } from "./measures.ts";

export const CHALLENGE_MEASURES = ["rides", "miles", "hours", "days"] as const;
export type Measure = (typeof CHALLENGE_MEASURES)[number];
export const isMeasure = (v: unknown): v is Measure => (CHALLENGE_MEASURES as readonly unknown[]).includes(v);
/** The longest a challenge can run (the database holds the same). */
export const CHALLENGE_MAX_DAYS = 366;
export const CHALLENGE_TITLE_CHARS = 80;
export const CHALLENGE_ABOUT_CHARS = 500;
const DECIMALS = 100;
const TENTHS = 10;
const TARGET_MAX = 1_000_000;

export function measureLabel(m: Measure, u: Units): string {
  if (m === "miles") return u === "metric" ? "Distance (km)" : "Distance (miles)";
  return m === "rides" ? "Rides" : m === "hours" ? "Hours" : "Days ridden";
}
const many = (n: number, one: string) => `${n} ${n === 1 ? one : `${one}s`}`;
/** A score or target in words. The database keeps distance in miles; metric members see km. */
export function amountWords(m: Measure, value: number, u: Units): string {
  if (m === "miles") {
    const v = u === "metric" ? (value * M_PER_MILE) / M_PER_KM : value;
    return `${Math.round(v * TENTHS) / TENTHS} ${u === "metric" ? "km" : "mi"}`;
  }
  return many(value, m === "rides" ? "ride" : m === "hours" ? "hour" : "day");
}
/** A target as typed (km for metric members) in the unit the database keeps. */
export function storedTarget(m: Measure, typed: number, u: Units): number {
  const v = m === "miles" && u === "metric" ? (typed * M_PER_KM) / M_PER_MILE : typed;
  return Math.round(v * DECIMALS) / DECIMALS;
}

export type ChallengeInput = { title: string; about: string; measure: string; target: string; startsOn: string; endsOn: string; visibility: string };
const isDay = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
/** What is wrong with a new challenge, in plain words, or null. */
export function challengeProblem(c: ChallengeInput, today: string): string | null {
  if (!c.title.trim()) return "Give the challenge a name.";
  if (!isMeasure(c.measure)) return "Pick what the challenge counts.";
  if (c.target.trim() && !(Number(c.target) > 0 && Number(c.target) <= TARGET_MAX)) return "The target is a number above 0, or leave it empty.";
  if (!isDay(c.startsOn) || !isDay(c.endsOn)) return "Pick the first and last day.";
  if (c.endsOn < c.startsOn) return "The last day can't be before the first day.";
  if (c.endsOn < today) return "The last day has already passed.";
  if (c.endsOn > ymdAdd(c.startsOn, CHALLENGE_MAX_DAYS)) return `A challenge can run ${CHALLENGE_MAX_DAYS} days at most.`;
  return c.visibility === "members" || c.visibility === "private" ? null : "Pick who can join.";
}

/** The database's refusal when joining, in plain words. */
export function joinProblem(message: string): string {
  if (message.includes("HG_OVER")) return "This challenge has ended.";
  if (message.includes("HG_FULL")) {
    const most = /HG_FULL: (\d+)/.exec(message)?.[1];
    return most ? `This challenge is full. It holds ${most} riders at most.` : "This challenge is full.";
  }
  if (message.includes("HG_NOT_FOUND")) return "That challenge isn't open to you, or it was removed.";
  return "You didn't join. Check your signal and try again.";
}

export type ChallengeDates = { starts_on: string; ends_on: string };
export const challengeState = (c: ChallengeDates, today: string): "over" | "soon" | "on" => (c.ends_on < today ? "over" : c.starts_on > today ? "soon" : "on");
/** "Place 1, tied" when another rider has the same place. */
export const placeWords = (place: number, all: readonly { place: number }[]) =>
  `Place ${place}${all.filter((r) => r.place === place).length > 1 ? ", tied" : ""}`;
