import { STATBOOK_LIMITS } from "../config/statbook-limits.ts";
import { countMoneyOnce, type MoneyRow } from "./money-once.ts";

export type SimRun = {
  horseUuid: string;
  resultOn: string;
  timeMs: number;
  potCents: number;
};

type SimPay = { horseUuid: string; division: string; place: number; moneyCents: number };

function divisionCuts(fastestMs: number, divisions: number, splitMs: number): number[] {
  const cuts: number[] = [];
  for (let i = 0; i < divisions; i += 1) cuts.push(fastestMs + i * splitMs);
  return cuts;
}

function placeInDivision(timeMs: number, cuts: readonly number[]): number {
  const idx = cuts.findIndex((cut) => timeMs <= cut);
  return idx === -1 ? cuts.length : idx + 1;
}

function splitSimPays(runs: readonly SimRun[], potCents: number, divisions: number, splitMs: number, firstPct: number): SimPay[] {
  if (runs.length === 0 || divisions <= 0 || potCents <= 0) return [];
  const fastest = Math.min(...runs.map((run) => run.timeMs));
  const cuts = divisionCuts(fastest, divisions, splitMs);
  const base = Math.floor(potCents / divisions);
  const rem = potCents - base * divisions;
  const pots = Array.from({ length: divisions }, (_, i) => base + (i === 0 ? rem : 0));
  const grouped: SimRun[][] = Array.from({ length: divisions }, () => []);
  for (const run of runs) {
    const slot = Math.min(placeInDivision(run.timeMs, cuts), divisions) - 1;
    grouped[slot]?.push(run);
  }
  let rolled = 0;
  const out: SimPay[] = [];
  for (let d = 0; d < divisions; d += 1) {
    const group = [...(grouped[d] ?? [])].sort((a, b) => a.timeMs - b.timeMs);
    const pot = (pots[d] ?? 0) + rolled;
    rolled = 0;
    if (group.length === 0) {
      rolled = pot;
      continue;
    }
    const label = `${d + 1}D`;
    if (group.length === 1) {
      out.push({ horseUuid: group[0]!.horseUuid, division: label, place: 1, moneyCents: pot });
      continue;
    }
    const first = Math.floor((pot * firstPct) / STATBOOK_LIMITS.percentWhole);
    const rest = pot - first;
    const share = Math.floor(rest / (group.length - 1));
    const leftover = rest - share * (group.length - 1);
    group.forEach((run, i) => {
      out.push({ horseUuid: run.horseUuid, division: label, place: i + 1, moneyCents: i === 0 ? first + leftover : share });
    });
  }
  if (rolled > 0 && out[0]) out[0] = { ...out[0], moneyCents: out[0].moneyCents + rolled };
  const paid = out.reduce((sum, row) => sum + row.moneyCents, 0);
  if (out[0] && paid !== potCents) out[0] = { ...out[0], moneyCents: out[0].moneyCents + (potCents - paid) };
  return out;
}

export function simulateSidepotEarnings(
  rows: readonly MoneyRow[],
  asOfYear: number,
  yearsBack: number = STATBOOK_LIMITS.simulatorYears,
  runs: readonly SimRun[] = [],
  splitMs: number = STATBOOK_LIMITS.halfSplitMs,
  firstPct: number = STATBOOK_LIMITS.firstPct,
): {
  fromYear: number;
  uniqueCents: number;
  runs: number;
  fourPays: SimPay[];
  fivePays: SimPay[];
  fourCents: number;
  fiveCents: number;
} {
  const fromYear = asOfYear - yearsBack;
  const YEAR_LEN = 4;
  const windowed = rows.filter((row) => Number(row.resultOn.slice(0, YEAR_LEN)) >= fromYear);
  const once = countMoneyOnce(windowed);
  const liveRuns = runs.filter((run) => Number(run.resultOn.slice(0, YEAR_LEN)) >= fromYear);
  const pot = liveRuns.reduce((sum, run) => sum + run.potCents, 0);
  const fourPays = splitSimPays(liveRuns, pot, STATBOOK_LIMITS.divisionFour, splitMs, firstPct);
  const fivePays = splitSimPays(liveRuns, pot, STATBOOK_LIMITS.divisionFive, splitMs, firstPct);
  return {
    fromYear,
    uniqueCents: once.uniqueCents,
    runs: once.kept.length,
    fourPays,
    fivePays,
    fourCents: fourPays.reduce((sum, row) => sum + row.moneyCents, 0),
    fiveCents: fivePays.reduce((sum, row) => sum + row.moneyCents, 0),
  };
}
