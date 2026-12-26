// The words a foal watch screen says about time. Pure, so the screens and the unit tests share them.
import { MINUTE_MS } from "../config/limits.ts";

const HOUR_MINUTES = 60;
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Whole minutes since a moment. Never below 0, so a device or phone clock running ahead reads as now. */
export function minutesSince(at: string, now: Date): number {
  const ms = now.getTime() - new Date(at).getTime();
  return Number.isFinite(ms) && ms > 0 ? Math.floor(ms / MINUTE_MS) : 0;
}

/** "just now", "12 minutes ago", "2 hours 5 minutes ago". */
export function sinceWords(at: string, now: Date): string {
  const total = minutesSince(at, now);
  if (total < 1) return "just now";
  const hours = Math.floor(total / HOUR_MINUTES), rest = total % HOUR_MINUTES;
  if (!hours) return `${many(total, "minute")} ago`;
  return `${many(hours, "hour")}${rest ? ` ${many(rest, "minute")}` : ""} ago`;
}

export const raisedWords = (source: "person" | "device" | null, by: string | null) =>
  source === "device" ? "Her alarm device went off" : `${by ?? "Someone on her watch"} called it`;

/** `since` is the time already written for this member, like "2:10 AM". */
export const quietWords = (since: string, mare?: string) =>
  `${mare ? `${mare}'s` : "Her"} alarm hasn't been heard from since ${since}. Go and look.`;

export const ENDED_WORDS = { foaled: "She foaled", false_alarm: "False alarm", still_watching: "Kept watching" } as const;
