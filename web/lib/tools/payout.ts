import { need } from "../../src/core/data/need.ts";
// Barrel-race payout maths. Pure and unit-tested. All money is worked in whole cents so places add up exactly.
// purse = entries x entry fee x (percent paid back / 100) + added money. Each division gets a share of the purse,
// and inside a division the places split that share by the place percents (for example 40/30/20/10).

export type PayoutInput = {
  entries: number;
  entryFee: number;
  addedMoney?: number;
  /** Percent of entry fees paid back into the purse. Default 100. */
  paybackPct?: number;
  /** Number of divisions (1D, 2D, ...). Default 1. */
  divisions?: number;
  /** Each division's share of the purse, in percent. Default equal. */
  divisionPcts?: number[];
  /** Each paid place's share of a division, in percent. Default 40/30/20/10. */
  placePcts?: number[];
};

export type DivisionPayout = { name: string; pct: number; totalCents: number; places: { place: number; pct: number; cents: number }[] };
export type PayoutResult = {
  purseCents: number; feesCents: number; paidBackCents: number; addedCents: number; keptCents: number;
  divisions: DivisionPayout[]; assumptions: string[]; working: string[];
};

export const DEFAULT_PLACE_PCTS = [40, 30, 20, 10];
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const cents = (d: number) => Math.round(d * 100);
export const usd = (c: number) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: c % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;

/** Split `total` cents by percents using the largest-remainder rule, so the parts add up to exactly `total`. */
export function splitByPct(total: number, pcts: number[]): number[] {
  const s = sum(pcts);
  if (!(s > 0)) return pcts.map(() => 0);
  const raw = pcts.map((p) => (total * p) / s);
  const out = raw.map(Math.floor);
  let left = total - sum(out);
  const order = raw.map((r, i) => ({ i, f: r - Math.floor(r) })).sort((a, b) => b.f - a.f || a.i - b.i);
  for (let k = 0; left > 0 && k < order.length; k++, left--) out[need(order[k], "order[k]").i] = (out[need(order[k], "order[k]").i] ?? 0) + 1;
  return out;
}

export function barrelPayout(i: PayoutInput): PayoutResult | { error: string } {
  const entries = Math.round(i.entries);
  if (!Number.isFinite(entries) || entries < 1 || entries > 5000) return { error: "Entries should be a whole number from 1 to 5000." };
  if (!Number.isFinite(i.entryFee) || i.entryFee < 0 || i.entryFee > 100000) return { error: "Entry fee should be a dollar amount of 0 or more." };
  const added = i.addedMoney ?? 0;
  if (!Number.isFinite(added) || added < 0 || added > 10_000_000) return { error: "Added money should be a dollar amount of 0 or more." };
  const assumptions: string[] = [];
  let payback = i.paybackPct;
  if (payback == null) { payback = 100; assumptions.push("Percent of entry fees paid back was not given, so I assumed 100%."); }
  if (!Number.isFinite(payback) || payback < 0 || payback > 100) return { error: "Percent paid back should be between 0 and 100." };

  let nDiv = i.divisionPcts?.length ?? i.divisions ?? 1;
  nDiv = Math.round(nDiv);
  if (!Number.isFinite(nDiv) || nDiv < 1 || nDiv > 6) return { error: "Divisions should be from 1 to 6." };
  let divPcts = i.divisionPcts;
  if (divPcts && (divPcts.length !== nDiv || divPcts.some((p) => !(p >= 0)) || !(sum(divPcts) > 0))) return { error: "Division percents should be one number for each division." };
  if (!divPcts) {
    divPcts = Array(nDiv).fill(100 / nDiv);
    if (nDiv > 1) assumptions.push(`Division split was not given, so the purse is split equally across the ${nDiv} divisions (${(100 / nDiv).toFixed(2).replace(/\.?0+$/, "")}% each).`);
  } else if (Math.abs(sum(divPcts) - 100) > 0.01) {
    assumptions.push(`Division percents add to ${sum(divPcts)}%, so I scaled them to 100%.`);
  }
  let placePcts = i.placePcts;
  if (!placePcts || placePcts.length === 0) {
    placePcts = DEFAULT_PLACE_PCTS;
    assumptions.push("Place split was not given, so I used 40/30/20/10 for 1st to 4th in each division.");
  }
  if (placePcts.length > 20 || placePcts.some((p) => !(p >= 0)) || !(sum(placePcts) > 0)) return { error: "Place percents should be positive numbers, up to 20 places." };
  if (Math.abs(sum(placePcts) - 100) > 0.01) assumptions.push(`Place percents add to ${sum(placePcts)}%, so I scaled them to 100%.`);

  const feesCents = cents(entries * i.entryFee);
  const paidBackCents = Math.round((feesCents * payback) / 100);
  const addedCents = cents(added);
  const purseCents = paidBackCents + addedCents;
  const keptCents = feesCents - paidBackCents;
  const divTotals = splitByPct(purseCents, divPcts);
  const names = ["1D", "2D", "3D", "4D", "5D", "6D"];
  const divisions: DivisionPayout[] = divTotals.map((total, d) => {
    const placeCents = splitByPct(total, placePcts!);
    return { name: nDiv === 1 ? "Open" : (names[d] ?? `${d + 1}D`), pct: ((divPcts![d] ?? 0) / sum(divPcts!)) * 100, totalCents: total, places: placeCents.map((c, p) => ({ place: p + 1, pct: ((placePcts![p] ?? 0) / sum(placePcts!)) * 100, cents: c })) };
  });
  const working = [
    `Entry fees: ${entries} entries x ${usd(cents(i.entryFee))} = ${usd(feesCents)}`,
    `Paid back at ${payback}%: ${usd(paidBackCents)}${keptCents > 0 ? ` (${usd(keptCents)} kept for costs)` : ""}`,
    `Purse: ${usd(paidBackCents)} + ${usd(addedCents)} added = ${usd(purseCents)}`,
    ...divisions.map((d) => `${d.name}: ${Math.round(d.pct * 100) / 100}% of purse = ${usd(d.totalCents)}, paid ${d.places.map((p) => `${ord(p.place)} ${usd(p.cents)}`).join(", ")}`),
  ];
  return { purseCents, feesCents, paidBackCents, addedCents, keptCents, divisions, assumptions, working };
}

export const ord = (n: number) => `${n}${["th", "st", "nd", "rd"][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10 < 4 ? n % 10 : 0]}`;
