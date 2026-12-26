import { CENTS } from "../config/limits.ts";
import type { Cost } from "./types.ts";

export const dollars = (cents: number) => (cents / CENTS).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: cents % CENTS ? 2 : 0 });
export type Total = { spent: number; earned: number; left: number };
export function total(costs: Pick<Cost, "cents" | "money_in">[]): Total {
  const spent = costs.filter((c) => !c.money_in).reduce((s, c) => s + c.cents, 0);
  const earned = costs.filter((c) => c.money_in).reduce((s, c) => s + c.cents, 0);
  return { spent, earned, left: earned - spent };
}
/** Spent on each kind, most first. */
export function byKind(costs: Pick<Cost, "cents" | "money_in" | "kind">[]): [string, number][] {
  const m = new Map<string, number>();
  for (const c of costs) if (!c.money_in) m.set(c.kind, (m.get(c.kind) ?? 0) + c.cents);
  return [...m].sort((a, b) => b[1] - a[1]);
}
export type BillLines = { head: number; runs: number; per_head_cents: number | null; per_run_cents: number | null; flat_cents: number | null };
export const billTotal = (b: BillLines) => b.head * (b.per_head_cents ?? 0) + b.runs * (b.per_run_cents ?? 0) + (b.flat_cents ?? 0);
