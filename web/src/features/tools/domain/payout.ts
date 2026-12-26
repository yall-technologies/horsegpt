// Barrel-race payout maths. Pure and unit-tested. All money is worked in whole cents so places add up exactly.
// purse = entries x entry fee x (percent paid back / 100) + added money. Each division gets a share of the purse,
// and inside a division the places split that share by the place percents (for example 40/30/20/10).
// Producer Office owns the rule: the usual splits and the rounding are its own (lib/producer-core), so the AI, this app and the show office agree.
import { defaultDivisionSplit, defaultPlacePcts, splitCents } from "../../../../lib/producer-core.ts";
import type { ToolsRules } from "../config/tools-defaults.ts";

export type PayoutInput = {
  entries: number;
  entryFee: number;
  addedMoney?: number;
  /** Percent of entry fees paid back into the purse. Default 100. */
  paybackPct?: number;
  /** Number of divisions (1D, 2D, ...). Default 1. */
  divisions?: number;
  /** Each division's share of the purse, in percent. Default: the show office's usual split. */
  divisionPcts?: number[];
  /** Each paid place's share of a division, in percent. Default 40/30/20/10. */
  placePcts?: number[];
};

export type DivisionPayout = { name: string; pct: number; totalCents: number; places: { place: number; pct: number; cents: number }[] };
export type PayoutResult = {
  purseCents: number; feesCents: number; paidBackCents: number; addedCents: number; keptCents: number;
  divisions: DivisionPayout[]; assumptions: string[]; working: string[];
};

const PLACES_USUAL = 4;
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const cents = (d: number) => Math.round(d * 100);
export const usd = (c: number) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: c % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;

/** The show office's own rounding: whole cents, and what rounds off stays with the first. Percents that don't add to 100 are scaled. */
const share = (total: number, pcts: number[]) => splitCents(total, pcts.map((p) => (p * 100) / sum(pcts)));

const MOST = { entries: 5000, feeUsd: 100_000, addedUsd: 10_000_000, divisions: 6, places: 20 };
const SLACK = 0.01;
const pct2 = (p: number) => Math.round(p * 100) / 100;

export function barrelPayout(i: PayoutInput): PayoutResult | { error: string } {
  const entries = Math.round(i.entries);
  if (!Number.isFinite(entries) || entries < 1 || entries > MOST.entries) return { error: "Entries should be a whole number from 1 to 5000." };
  if (!Number.isFinite(i.entryFee) || i.entryFee < 0 || i.entryFee > MOST.feeUsd) return { error: "Entry fee should be a dollar amount of 0 or more." };
  const added = i.addedMoney ?? 0;
  if (!Number.isFinite(added) || added < 0 || added > MOST.addedUsd) return { error: "Added money should be a dollar amount of 0 or more." };
  const assumptions: string[] = [];
  let payback = i.paybackPct;
  if (payback == null) { payback = 100; assumptions.push("Percent of entry fees paid back was not given, so I assumed 100%."); }
  if (!Number.isFinite(payback) || payback < 0 || payback > 100) return { error: "Percent paid back should be between 0 and 100." };

  let nDiv = i.divisionPcts?.length ?? i.divisions ?? 1;
  nDiv = Math.round(nDiv);
  if (!Number.isFinite(nDiv) || nDiv < 1 || nDiv > MOST.divisions) return { error: "Divisions should be from 1 to 6." };
  let divPcts = i.divisionPcts;
  if (divPcts && (divPcts.length !== nDiv || divPcts.some((p) => !(p >= 0)) || !(sum(divPcts) > 0))) return { error: "Division percents should be one number for each division." };
  if (!divPcts) {
    divPcts = defaultDivisionSplit(nDiv);
    if (nDiv > 1) assumptions.push(`Division split was not given, so I used the show office's usual ${divPcts.join("/")} for ${nDiv} divisions.`);
  } else if (Math.abs(sum(divPcts) - 100) > SLACK) {
    assumptions.push(`Division percents add to ${sum(divPcts)}%, so I scaled them to 100%.`);
  }
  let placePcts = i.placePcts;
  if (!placePcts || placePcts.length === 0) {
    placePcts = defaultPlacePcts(PLACES_USUAL);
    assumptions.push("Place split was not given, so I used 40/30/20/10 for 1st to 4th in each division.");
  }
  if (placePcts.length > MOST.places || placePcts.some((p) => !(p >= 0)) || !(sum(placePcts) > 0)) return { error: "Place percents should be positive numbers, up to 20 places." };
  if (Math.abs(sum(placePcts) - 100) > SLACK) assumptions.push(`Place percents add to ${sum(placePcts)}%, so I scaled them to 100%.`);

  const feesCents = cents(entries * i.entryFee);
  const paidBackCents = Math.round((feesCents * payback) / 100);
  const addedCents = cents(added);
  const purseCents = paidBackCents + addedCents;
  const keptCents = feesCents - paidBackCents;
  const divTotals = share(purseCents, divPcts);
  const names = ["1D", "2D", "3D", "4D", "5D", "6D"];
  const divisions: DivisionPayout[] = divTotals.map((total, d) => {
    const placeCents = share(total, placePcts!);
    return { name: nDiv === 1 ? "Open" : (names[d] ?? `${d + 1}D`), pct: ((divPcts![d] ?? 0) / sum(divPcts!)) * 100, totalCents: total, places: placeCents.map((c, p) => ({ place: p + 1, pct: ((placePcts![p] ?? 0) / sum(placePcts!)) * 100, cents: c })) };
  });
  const working = [
    `Entry fees: ${entries} entries x ${usd(cents(i.entryFee))} = ${usd(feesCents)}`,
    `Paid back at ${payback}%: ${usd(paidBackCents)}${keptCents > 0 ? ` (${usd(keptCents)} kept for costs)` : ""}`,
    `Purse: ${usd(paidBackCents)} + ${usd(addedCents)} added = ${usd(purseCents)}`,
    ...divisions.map((d) => `${d.name}: ${pct2(d.pct)}% of purse = ${usd(d.totalCents)}, paid ${d.places.map((p) => `${ord(p.place)} ${usd(p.cents)}`).join(", ")}`),
  ];
  return { purseCents, feesCents, paidBackCents, addedCents, keptCents, divisions, assumptions, working };
}

const SUFFIX = ["th", "st", "nd", "rd"];
const TEENS = { from: 11, to: 13 };
const TENS = 10;
export function ord(n: number): string {
  const teen = n % 100 >= TEENS.from && n % 100 <= TEENS.to;
  return `${n}${(teen ? null : SUFFIX[n % TENS]) ?? "th"}`;
}

export type DivisionMoney = { cents: number; pct: number; places: { place: number; pct: number; cents: number }[] };
/**
 * A purse the database already worked out, split into divisions and places in whole cents. What rounds off stays
 * with 1D and with 1st place, so every cent of the purse is paid.
 */
export function divisionMoney(purseCents: number, divisionPcts: number[], placePcts: number[]): DivisionMoney[] {
  return splitCents(purseCents, divisionPcts).map((cents, d) => ({
    cents, pct: divisionPcts[d] ?? 0,
    places: splitCents(cents, placePcts).map((c, p) => ({ place: p + 1, pct: placePcts[p] ?? 0, cents: c })),
  }));
}

/**
 * The NBHA standard payout from the Admin settings: each division's share, and the places paid for this many entries.
 * placePcts is null for 5D, which has no standard places table. Null when NBHA standard has no split for this count.
 */
export function nbhaPlan(nbha: ToolsRules["nbha"], divisions: number, entries: number): { divisionPcts: number[]; placePcts: number[] | null } | null {
  const key = (["3", "4", "5"] as const).find((k) => Number(k) === divisions);
  if (!key) return null;
  const bands = key === "5" ? [] : nbha.places[key];
  const band = bands.find((b) => b.upTo === null || entries <= b.upTo);
  return { divisionPcts: nbha.shares[key], placePcts: band?.pcts ?? null };
}
