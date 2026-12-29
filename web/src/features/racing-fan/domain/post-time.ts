import { safeTz, zonedToUtc } from "../../../../lib/care-dates.ts";
import type { Race } from "./race.ts";

type Timed = Pick<Race, "race_date" | "starts_at" | "tz">;

/** Post time as "HH:MM" on the clock where the race is, or "" with none. The race's day is a day there too, so the two always belong together. */
export function postTime(r: Timed): string {
  if (!r.starts_at) return "";
  return new Intl.DateTimeFormat("en-GB", { timeZone: safeTz(r.tz), hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(r.starts_at));
}

/** What to save for the time typed: nothing when it's the time the race already has, so saving a video link never moves a race. */
export function newPostTime(r: Timed, typed: string): { starts_at?: string | null } {
  if (typed === postTime(r)) return {};
  return { starts_at: typed ? zonedToUtc(r.race_date, typed, safeTz(r.tz)) : null };
}
