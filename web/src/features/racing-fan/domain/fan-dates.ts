import { shortDate } from "../../../../lib/care-dates.ts";
// "Jun 3" or "Jun 3 to Jun 5", as the fan games say a show's days.
export function showDates(e: { starts_on: string; ends_on: string | null }): string {
  return e.ends_on && e.ends_on !== e.starts_on ? `${shortDate(e.starts_on)} to ${shortDate(e.ends_on)}` : shortDate(e.starts_on);
}
