// Price and prospect scoring for /sales/price. Pure functions only: every number the screen shows comes from
// here, from explicit inputs, with the weights shown to the member. It is an estimate, not an appraisal.
import { outcomeOf } from "./format.ts";

export type SaleRow = {
  horse: string; sire: string | null; dam: string | null; sex: string | null; foal_date: string | null;
  price: number | null; currency: string | null; sale_name: string; sale_date: string | null;
  result_status: string | null; source_platform: string | null; source_url: string | null;
};

// Linear-interpolated percentile (p 0..100) of a list of numbers. Null for an empty list.
export function percentile(values: number[], p: number): number | null {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  if (v.length === 1) return (v[0] ?? 0);
  const rank = (Math.min(100, Math.max(0, p)) / 100) * (v.length - 1);
  const lo = Math.floor(rank);
  const hi = Math.ceil(rank);
  return (v[lo] ?? 0) + ((v[hi] ?? 0) - (v[lo] ?? 0)) * (rank - lo);
}
export const median = (values: number[]) => percentile(values, 50);

export type PriceRange = { currency: string; count: number; low: number; median: number; high: number; sources: string[] };

// 25th-75th percentile and median of sold prices, one range per currency (never converted or mixed).
export function priceRanges(rows: SaleRow[]): PriceRange[] {
  const by = new Map<string, { prices: number[]; sources: Set<string> }>();
  for (const r of rows) {
    if (outcomeOf(r.result_status, r.price) !== "sold" || !r.price || r.price <= 0) continue;
    const cur = (r.currency ?? "USD").toUpperCase();
    const g = by.get(cur) ?? { prices: [], sources: new Set<string>() };
    g.prices.push(Number(r.price));
    if (r.source_platform) g.sources.add(r.source_platform);
    by.set(cur, g);
  }
  return [...by.entries()]
    .map(([currency, g]) => ({ currency, count: g.prices.length, low: percentile(g.prices, 25)!, median: median(g.prices)!, high: percentile(g.prices, 75)!, sources: [...g.sources].sort() }))
    .sort((a, b) => b.count - a.count);
}

export type CompTier = "sire" | "grandsire";
export type Comparable<T extends SaleRow = SaleRow> = T & { tier: CompTier };

const norm = (s: string | null | undefined) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

// Comparable sales: the sire's offspring first; when fewer than `enough` of those sold, add the sire's sire's.
// The horse itself is left out (its own past sale is not a comparable). Newest first, max 40.
export function pickComparables<T extends SaleRow>(bySire: T[], byGrandsire: T[], horseName: string | null, enough = 5): Comparable<T>[] {
  const self = norm(horseName);
  const seen = new Set<string>();
  const keep = (r: SaleRow) => {
    const k = `${norm(r.horse)}|${norm(r.sale_name)}`;
    if ((self && norm(r.horse) === self) || seen.has(k)) return false;
    seen.add(k);
    return true;
  };
  const a: Comparable<T>[] = bySire.filter(keep).map((r) => ({ ...r, tier: "sire" }));
  const soldA = a.filter((r) => outcomeOf(r.result_status, r.price) === "sold").length;
  const b: Comparable<T>[] = soldA < enough ? byGrandsire.filter(keep).map((r) => ({ ...r, tier: "grandsire" })) : [];
  const date = (r: SaleRow) => r.sale_date ?? "";
  return [...a, ...b].sort((x, y) => (x.tier === y.tier ? date(y).localeCompare(date(x)) : x.tier === "sire" ? -1 : 1)).slice(0, 40);
}

export type Confidence = "low" | "medium" | "high";
// How sure the range is, from how many comparable horses actually sold.
export function confidenceOf(soldComparables: number): Confidence {
  if (soldComparables >= 12) return "high";
  if (soldComparables >= 5) return "medium";
  return "low";
}

export type ScoreInput = {
  sireMedian: number | null;      // sire's offspring sale median (main currency)
  allMedian: number | null;       // median of all sales in the same currency (the baseline)
  sirePrograms: number | null;    // distinct incentive programs the sire is enrolled in (null = not known)
  damProduce: number | null;      // dam's foals on record (null = dam not known)
  age: number | null;             // age at the time of pricing, in years (null = not known)
  soldComparables: number;
};
export type Factor = { key: "sire_sales" | "incentives" | "dam" | "age"; label: string; weight: number; points: number | null; why: string };
export type ProspectScore = { score: number | null; confidence: Confidence; factors: Factor[]; usedWeight: number };

export const WEIGHTS = { sire_sales: 40, incentives: 25, dam: 15, age: 20 } as const;
const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

// Sire's offspring median vs all sales: same as the baseline = 50, twice = 100, half = 0 (log scale).
export function sireSalesPoints(sireMedian: number | null, allMedian: number | null): number | null {
  if (!sireMedian || !allMedian || sireMedian <= 0 || allMedian <= 0) return null;
  return clamp(50 + 50 * Math.log2(sireMedian / allMedian));
}
// Incentive programs: 20 points each, 5 or more programs = 100. Zero programs is a real 0, not "unknown".
export function incentivePoints(programs: number | null): number | null {
  return programs == null ? null : clamp(programs * 20);
}
// Dam's produce on record: a proven producer scores higher; a maiden or first-foal dam sits in the middle.
export function damPoints(produce: number | null): number | null {
  if (produce == null) return null;
  if (produce >= 6) return 80;
  if (produce >= 3) return 70;
  if (produce >= 1) return 55;
  return 40;
}
// Age: yearlings and 2-year-olds are the futurity prospects buyers pay most for.
export function agePoints(age: number | null): number | null {
  if (age == null || age < 0) return null;
  if (age === 1 || age === 2) return 100;
  if (age === 3) return 85;
  if (age === 0) return 70;
  if (age === 4) return 65;
  return 45;
}

// Prospect score 0-100: weighted mean of the factors that are known; unknown factors are left out and the
// remaining weights rescaled (each factor shows its weight and points, so the member sees exactly why).
export function prospectScore(i: ScoreInput): ProspectScore {
  const ratio = i.sireMedian && i.allMedian ? i.sireMedian / i.allMedian : null;
  const factors: Factor[] = [
    { key: "sire_sales", label: "Sire's offspring at auction", weight: WEIGHTS.sire_sales, points: sireSalesPoints(i.sireMedian, i.allMedian),
      why: ratio == null ? "Not enough sold offspring to compare." : `Median ${ratio >= 1 ? `${ratio.toFixed(1)}x` : `${Math.round(ratio * 100)}% of`} the median of all sales.` },
    { key: "incentives", label: "Sire's incentive programs", weight: WEIGHTS.incentives, points: incentivePoints(i.sirePrograms),
      why: i.sirePrograms == null ? "Incentive records couldn't be read." : i.sirePrograms === 0 ? "Not enrolled in any program on record." : `Enrolled in ${i.sirePrograms} ${i.sirePrograms === 1 ? "program" : "programs"} on record.` },
    { key: "dam", label: "Dam's produce", weight: WEIGHTS.dam, points: damPoints(i.damProduce),
      why: i.damProduce == null ? "Dam not known, or no foals of hers on record." : i.damProduce === 0 ? "No other foals on record." : `${i.damProduce} ${i.damProduce === 1 ? "foal" : "foals"} on record.` },
    { key: "age", label: "Age", weight: WEIGHTS.age, points: agePoints(i.age),
      why: i.age == null ? "Foal year not known." : i.age === 0 ? "Weanling." : `${i.age} ${i.age === 1 ? "year" : "years"} old.` },
  ];
  const known = factors.filter((f) => f.points != null);
  const usedWeight = known.reduce((s, f) => s + f.weight, 0);
  const score = usedWeight >= 40 ? clamp(known.reduce((s, f) => s + f.weight * (f.points as number), 0) / usedWeight) : null;
  return { score, confidence: confidenceOf(i.soldComparables), factors, usedWeight };
}

export function ageAt(foalYear: number | null, year: number): number | null {
  return foalYear && foalYear > 1900 && foalYear <= year ? year - foalYear : null;
}
