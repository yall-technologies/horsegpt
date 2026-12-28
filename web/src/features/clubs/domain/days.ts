import { addDays } from "@/lib/care-dates";

const MOST_DAYS = 62;

/** Every day of a camp, first to last. A very long one stops at two months. */
export function campDays(from: string, to: string): string[] {
  const days: string[] = [];
  for (let d = from; d <= to && days.length < MOST_DAYS; d = addDays(d, 1)) days.push(d);
  return days;
}
