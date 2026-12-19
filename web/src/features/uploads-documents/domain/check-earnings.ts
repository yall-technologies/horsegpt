import { FileRead, cents } from "./extract-core-shared";
import { money } from "./money";

// ---------- Earnings math ----------

export type EarningsCheck = { rows: number; sum: number; printed: number | null; matches: boolean | null };

export function checkEarnings(read: FileRead): EarningsCheck {
  const sum = read.placings.reduce((t, p) => t + cents(p.money ?? 0), 0) / 100;
  const printed = read.earnings_total;
  return { rows: read.placings.length, sum, printed, matches: printed == null ? null : cents(printed) === cents(sum) };
}
