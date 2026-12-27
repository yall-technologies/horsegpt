import { shortDate, timeIn, todayIn, ymdIn } from "../../../../lib/care-dates.ts";

/** "Dec 27, 3:15 PM" in the member's own time zone. */
export const whenWords = (at: string, tz: string): string => `${shortDate(ymdIn(at, tz), todayIn(tz))}, ${timeIn(at, tz)}`;
/** "3,200 volts", "0°F" or "75%". */
export function amount(value: number | string, unit: string | null): string {
  const n = Number(value).toLocaleString("en-US", { maximumFractionDigits: 2 });
  return !unit ? n : /^[%°]/.test(unit) ? `${n}${unit}` : `${n} ${unit}`;
}
