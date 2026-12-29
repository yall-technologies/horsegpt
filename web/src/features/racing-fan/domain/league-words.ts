import { addDays, daysBetween, longDate, weekday } from "../../../../lib/care-dates.ts";
import type { LeagueGame } from "./league.ts";
// What a league, fan club or watch party is called, its dates in words, and the dates a new league can start with.
export const KINDS = { league: "League", club: "Fan club", watch: "Watch party" } as const;
export type Kind = keyof typeof KINDS;
export const isKind = (s: string | undefined): s is Kind => s === "league" || s === "club" || s === "watch";

/** What the start form opens with. */
export type LeagueStart = { name?: string; about?: string; open?: boolean; game?: LeagueGame; from?: string; to?: string; lives?: number; track?: string; discipline?: string; last?: string };

export function datesWords(l: { starts_on: string | null; ends_on: string | null }): string | null {
  if (!l.starts_on) return null;
  return !l.ends_on || l.ends_on === l.starts_on ? longDate(l.starts_on) : `${longDate(l.starts_on)} to ${longDate(l.ends_on)}`;
}

const SATURDAY = 6, FOUR_WEEKS = 28, YEAR = 4;
export type ReadyDates = { label: string; from: string; to: string };
export function presets(today: string): ReadyDates[] {
  const day = weekday(today);
  const saturday = day === 0 ? today : addDays(today, SATURDAY - day);
  return [
    { label: "This weekend", from: saturday, to: day === 0 ? today : addDays(saturday, 1) },
    { label: "Four weeks", from: today, to: addDays(today, FOUR_WEEKS - 1) },
    { label: "This season", from: today, to: `${today.slice(0, YEAR)}-12-31` },
  ];
}
/** The next season: as many days as the last one, starting the day after it ended. */
export function nextDates(starts: string, ends: string): { from: string; to: string } {
  const from = addDays(ends, 1);
  return { from, to: addDays(from, daysBetween(starts, ends)) };
}
