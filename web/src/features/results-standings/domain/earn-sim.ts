import { STATBOOK_LIMITS } from "../config/statbook-limits.ts";
import { countMoneyOnce, type MoneyRow } from "./money-once.ts";

export function simulateSidepotEarnings(
  rows: readonly MoneyRow[],
  asOfYear: number,
  yearsBack = STATBOOK_LIMITS.simulatorYears,
): { fromYear: number; uniqueCents: number; runs: number } {
  const fromYear = asOfYear - yearsBack;
  const YEAR_LEN = 4;
  const windowed = rows.filter((row) => Number(row.resultOn.slice(0, YEAR_LEN)) >= fromYear);
  const once = countMoneyOnce(windowed);
  return { fromYear, uniqueCents: once.uniqueCents, runs: once.kept.length };
}
