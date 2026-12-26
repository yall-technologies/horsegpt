import { dueWords, longDate } from "../../../../lib/care-dates.ts";

export type Renewal = { late: boolean; soon: boolean; words: string };
/** Where a registration stands today: run out, due soon or fine. Null when no day is written down. */
export function renewalOf(renews: string | null, today: string, notice: string): Renewal | null {
  if (!renews) return null;
  if (renews < today) return { late: true, soon: false, words: `Ran out ${longDate(renews)}` };
  return { late: false, soon: renews <= notice, words: `Renew by ${longDate(renews)}, ${dueWords(renews, today).toLowerCase()}` };
}
