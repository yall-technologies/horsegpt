import { daysBetween } from "../../../../lib/care-dates.ts";
import type { Reading } from "@/lib/vitals";

// Where a watch stands today: the day it's on, the temperatures since it began, and any that were high. Pure, unit-tested in tests/unit/horse-health-home.test.mjs.
export type WatchDay = { day: number; days: number; over: boolean; checks: number; last: { temp: number; on: string } | null; fevers: { temp: number; on: string }[] };

export function watchDay(w: { startsOn: string; endsOn: string }, readings: Reading[], today: string, feverAbove: number): WatchDay {
  const temps = readings.filter((r) => r.temp != null && r.date >= w.startsOn && r.date <= today).map((r) => ({ temp: r.temp ?? 0, on: r.date })).sort((a, b) => b.on.localeCompare(a.on));
  const days = daysBetween(w.startsOn, w.endsOn) + 1, day = daysBetween(w.startsOn, today) + 1;
  return { day: Math.min(Math.max(day, 1), days), days, over: today > w.endsOn, checks: temps.length, last: temps[0] ?? null, fevers: temps.filter((t) => t.temp > feverAbove) };
}
