// A season budget against what entries cost so far and booked. All amounts are whole cents.
const FIRST_YEAR = 2000, LAST_YEAR = 2100;
const MOST_CENTS = 100_000_000_000;
const FULL = 100;

export const isBudgetYear = (year: number) => Number.isInteger(year) && year >= FIRST_YEAR && year <= LAST_YEAR;
export const isBudget = (cents: number | null): cents is number => cents !== null && Number.isInteger(cents) && cents >= 1 && cents <= MOST_CENTS;

/** What is left, or how far over, and how full the bar is (never past full). */
export function budgetSums(spent: number, budget: number): { left: number; over: number; percent: number } {
  return { left: Math.max(0, budget - spent), over: Math.max(0, spent - budget), percent: budget > 0 ? Math.min(FULL, Math.round((spent / budget) * FULL)) : FULL };
}
