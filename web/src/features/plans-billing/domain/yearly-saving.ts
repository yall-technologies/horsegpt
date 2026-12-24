import type { CatalogPlan } from "./plan-catalog";

const MONTHS = 12;
const PERCENT = 100;

/** What paying yearly really saves against 12 monthly payments, from the plan prices. The smallest saving wins, so the badge is true for every plan. */
export function yearlySavingPercent(plans: Pick<CatalogPlan, "monthlyCents" | "yearlyCents">[]): number {
  const savings = plans
    .filter((p) => (p.monthlyCents ?? 0) > 0 && p.yearlyCents !== null)
    .map((p) => Math.round((1 - (p.yearlyCents ?? 0) / ((p.monthlyCents ?? 0) * MONTHS)) * PERCENT));
  return savings.length ? Math.max(0, Math.min(...savings)) : 0;
}
