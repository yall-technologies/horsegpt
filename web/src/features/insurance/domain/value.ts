// Whether an insured value still looks like what horses like this one bring. A nudge to look, never an appraisal.
export type SalesLike = { sales: number; lowCents: number | null; middleCents: number | null; highCents: number | null; ownCents: number | null; ownOn: string | null; ownSale: string | null };
export type ValueWord = "few" | "over" | "under" | "near";
const WHOLE = 100;

/** "few" until there are enough sales to say anything. */
export function judgeValue(insuredCents: number, s: SalesLike, minSales: number, gapPercent: number): ValueWord {
  if (s.sales < minSales || !s.middleCents) return "few";
  const gap = ((insuredCents - s.middleCents) / s.middleCents) * WHOLE;
  return gap > gapPercent ? "over" : gap < -gapPercent ? "under" : "near";
}
