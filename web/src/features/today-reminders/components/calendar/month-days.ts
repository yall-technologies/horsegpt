import { addDays } from "@/lib/care-dates";
import { MONTH_SLICE, WEEK_DAYS } from "./grid-sizes";

const FULL_WEEKS = 5;

/** Every day a month's page shows, whole weeks at a time. The sixth week only when the month reaches it. */
export function monthDays(start: string, month: string): string[] {
  const weeks = addDays(start, FULL_WEEKS * WEEK_DAYS).slice(0, MONTH_SLICE) === month ? FULL_WEEKS + 1 : FULL_WEEKS;
  return Array.from({ length: weeks * WEEK_DAYS }, (_, i) => addDays(start, i));
}
