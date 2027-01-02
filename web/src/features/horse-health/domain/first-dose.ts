import { addDays } from "../../../../lib/care-dates.ts";
import type { Slot } from "./stages";

const MORNING = 7, HOURS_IN_DAY = 24, TWO = 2;

/** Where a new plan starts unless the member picks: 7 this morning while that is still ahead, else the next full hour. So a plan started tonight never begins with a missed dose. */
export function firstDose(today: string, now: string): Slot {
  const [h = 0, m = 0] = now.split(":").map(Number), next = h + (m > 0 ? 1 : 0);
  if (next <= MORNING) return { date: today, time: "07:00" };
  return next < HOURS_IN_DAY ? { date: today, time: `${String(next).padStart(TWO, "0")}:00` } : { date: addDays(today, 1), time: "00:00" };
}
