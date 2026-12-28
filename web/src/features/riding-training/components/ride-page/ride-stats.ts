import { longDate } from "@/lib/care-dates";
import { distWords, HOW_LABEL, minutesWords, speedWords, type Units } from "../../domain/ride-core";
import { climbWords, startWords, weatherWords } from "../../domain/ride-show";
import type { Stat } from "./stats";

type Numbers = {
  on_date: string; started_at: string | null; minutes: number | null; distance_m: number | null; avg_speed_mps: number | null; max_speed_mps: number | null;
  climb_m: number | null; weather: { temp_c: number; wind_mps: number; words: string } | null; how_it_went: number | null;
};

/** The numbers every ride page shows, the owner's and the read-only one. */
export function rideNumbers(r: Numbers, units: Units, tz: string, dayLabel: string): (Stat | false | null | "")[] {
  return [
    ["Date", longDate(r.on_date)],
    ["Kind", dayLabel],
    r.started_at !== null && ["Start time", startWords(r.started_at, tz)],
    r.minutes != null && ["Time", minutesWords(r.minutes)],
    r.distance_m ? ["Distance", distWords(r.distance_m, units)] : null,
    r.avg_speed_mps ? ["Average speed", speedWords(r.avg_speed_mps, units)] : null,
    r.max_speed_mps ? ["Top speed", speedWords(r.max_speed_mps, units)] : null,
    r.climb_m !== null && ["Climb", climbWords(r.climb_m, units)],
    r.weather ? ["Weather", weatherWords(r.weather, units)] : null,
    r.how_it_went ? ["How it went", `${r.how_it_went} of 5 · ${HOW_LABEL[r.how_it_went]}`] : null,
  ];
}
