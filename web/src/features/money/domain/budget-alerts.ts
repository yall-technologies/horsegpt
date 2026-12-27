// Which budgets are nearly used or over, from the month and year totals. Pure.
import { FULL_PCT } from "../config/money-limits";
import { monthOf, type TotalRow } from "./report";

export type Budget = { id: string; animalId: string | null; categoryId: string | null; period: "month" | "year"; cents: number };
export type BudgetAlert = Budget & { spent: number; over: boolean };

/** today is YYYY-MM-DD; rows cover at least this year so far. The fullest budgets come first. */
export function budgetAlerts(budgets: Budget[], rows: TotalRow[], today: string, nearPercent: number): BudgetAlert[] {
  const month = monthOf(today);
  const year = today.slice(0, today.indexOf("-"));
  return budgets.flatMap((b) => {
    const spent = rows.reduce((n, r) => {
      const inPeriod = b.period === "month" ? monthOf(r.month) === month : r.month.startsWith(year);
      const counts = r.direction === "out" && inPeriod && (!b.categoryId || r.categoryId === b.categoryId) && (!b.animalId || r.animalId === b.animalId);
      return counts ? n + r.cents : n;
    }, 0);
    return spent * FULL_PCT >= b.cents * nearPercent ? [{ ...b, spent, over: spent > b.cents }] : [];
  }).sort((a, b) => b.spent / b.cents - a.spent / a.cents);
}
