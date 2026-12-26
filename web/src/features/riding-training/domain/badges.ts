import { bestDayStreak, counts, type LogLite } from "./streaks.ts";
import { DAYS_PER_WEEK, M_PER_KM, MINUTES_PER_HOUR } from "./measures.ts";

const TEN_RIDES = 10;
const FIFTY_RIDES = 50;
const SHORT_STREAK_DAYS = 3;
const BADGE_HOURS = 10;

export type Badge = { key: string; title: string; how: string; earned: boolean };

/** Badges worked out from the log itself (nothing extra is stored). */
export function badges(logs: LogLite[], goalsDone: number): Badge[] {
  const real = logs.filter(counts);
  const rides = real.filter((l) => l.kind !== "fitness");
  const km = real.reduce((s, l) => s + Number(l.distance_m ?? 0), 0) / M_PER_KM;
  const hours = real.reduce((s, l) => s + (l.minutes ?? 0), 0) / MINUTES_PER_HOUR;
  const streak = bestDayStreak(logs);
  const B = (key: string, title: string, how: string, earned: boolean): Badge => ({ key, title, how, earned });
  return [
    B("first", "First ride", "Log your first ride or session.", rides.length >= 1),
    B("gps", "On the map", "Track a ride with GPS.", real.some((l) => l.source === "gps")),
    B("ten", "10 rides", "Log 10 rides.", rides.length >= TEN_RIDES),
    B("fifty", "50 rides", "Log 50 rides.", rides.length >= FIFTY_RIDES),
    B("streak3", "3 days in a row", "Ride or train 3 days in a row.", streak >= SHORT_STREAK_DAYS),
    B("streak7", "7-day streak", "Ride or train 7 days in a row.", streak >= DAYS_PER_WEEK),
    B("hours10", "10 hours", "Spend 10 hours riding or training.", hours >= BADGE_HOURS),
    B("km100", "100 km", "Cover 100 km (62 miles) on tracked rides.", km >= 100),
    B("fit", "Rider fit", "Log a rider fitness session.", real.some((l) => l.kind === "fitness")),
    B("goal", "Goal met", "Mark a goal done.", goalsDone >= 1),
  ];
}
