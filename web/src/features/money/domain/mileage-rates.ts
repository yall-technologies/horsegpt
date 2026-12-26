// The IRS sets the rate for a year and sometimes changes it mid-year, so a trip uses the rate of its own day.
export type Rate = { from: string; cents: number };

/** "2026-01-01=72.5; 2026-07-01=76" -> newest first. */
export function parseRates(text: string): Rate[] {
  return text.split(";").map((p) => /^\s*(\d{4}-\d{2}-\d{2})\s*=\s*(\d{1,3}(?:\.\d{1,3})?)\s*$/.exec(p)).filter((m): m is RegExpExecArray => m !== null)
    .map((m) => ({ from: m[1] ?? "", cents: Number(m[2]) })).sort((a, b) => b.from.localeCompare(a.from));
}
/** The rate on a day, or null when the list starts later. */
export const rateOn = (rates: Rate[], ymd: string): number | null => rates.find((r) => r.from <= ymd)?.cents ?? null;
