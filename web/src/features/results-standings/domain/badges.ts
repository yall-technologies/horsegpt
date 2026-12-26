// Badges as Admin wrote them: "First win: wins 1; $1,000 won: money 1000".
import type { Rates } from "./form.ts";

export type BadgeRule = { name: string; counts: "wins" | "checks" | "runs" | "money"; from: number };
const RULE = /^(.+):\s*(wins|checks|runs|money)\s+([\d.]+)$/i;
const OF: Record<BadgeRule["counts"], (r: Rates) => number> = { wins: (r) => r.won, checks: (r) => r.paid, runs: (r) => r.runs, money: (r) => r.money };

export const readBadges = (setting: string): BadgeRule[] => setting.split(";").flatMap((item) => {
  const m = RULE.exec(item.trim());
  return m ? [{ name: m[1]!.trim(), counts: m[2]!.toLowerCase() as BadgeRule["counts"], from: Number(m[3]) }] : [];
});

/** The highest badge earned of each kind: a hundred runs says ten already. */
export function earned(rules: BadgeRule[], r: Rates): BadgeRule[] {
  const top = new Map<BadgeRule["counts"], BadgeRule>();
  for (const b of rules) if (OF[b.counts](r) >= b.from && b.from > (top.get(b.counts)?.from ?? -1)) top.set(b.counts, b);
  return [...top.values()];
}
