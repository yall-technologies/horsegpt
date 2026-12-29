import { HOUR_MS } from "../config/finder.ts";

type Shift = { starts_at: string; ends_at: string };
/** Hours worked on shifts that are over, to the nearest tenth. */
export function hoursDone(shifts: Shift[], now: Date): number {
  const TENTH = 10;
  const ms = shifts.filter((s) => Date.parse(s.ends_at) <= now.getTime()).reduce((n, s) => n + Date.parse(s.ends_at) - Date.parse(s.starts_at), 0);
  return Math.round((ms / HOUR_MS) * TENTH) / TENTH;
}
