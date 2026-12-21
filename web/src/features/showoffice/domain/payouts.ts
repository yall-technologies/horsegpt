import { OFFICE_LIMITS, PERCENT_WHOLE } from "../config/office-limits.ts";

export type RunTime = { riderId: string; timeMs: number };

export type DivisionPay = { riderId: string; division: string; place: number; moneyCents: number };

export function divisionCuts(fastestMs: number, divisions: number, splitMs: number): number[] {
  const cuts: number[] = [];
  for (let i = 0; i < divisions; i += 1) {
    cuts.push(fastestMs + i * splitMs);
  }
  return cuts;
}

export function placeInDivision(timeMs: number, cuts: readonly number[]): number {
  const idx = cuts.findIndex((cut) => timeMs <= cut);
  return idx === -1 ? cuts.length : idx + 1;
}

export function divisionPots(potCents: number, divisions: number): number[] {
  if (divisions <= 0) return [];
  const base = Math.floor(potCents / divisions);
  const rem = potCents - base * divisions;
  return Array.from({ length: divisions }, (_, i) => base + (i === 0 ? rem : 0));
}

function payDivision(runs: readonly RunTime[], pot: number, firstPct: number, division: string): DivisionPay[] {
  if (runs.length === 0 || pot <= 0) return [];
  const ordered = [...runs].sort((a, b) => a.timeMs - b.timeMs);
  if (ordered.length === 1) {
    return [{ riderId: ordered[0]!.riderId, division, place: 1, moneyCents: pot }];
  }
  const first = Math.floor((pot * firstPct) / PERCENT_WHOLE);
  const rest = pot - first;
  const share = Math.floor(rest / (ordered.length - 1));
  const leftover = rest - share * (ordered.length - 1);
  return ordered.map((run, i) => ({
    riderId: run.riderId,
    division,
    place: i + 1,
    moneyCents: i === 0 ? first + leftover : share,
  }));
}

export function splitPayouts(
  runs: readonly RunTime[],
  potCents: number,
  firstPct: number,
  divisions: number,
  splitMs = OFFICE_LIMITS.halfSplitMs,
): DivisionPay[] {
  if (runs.length === 0 || divisions <= 0 || potCents <= 0) return [];
  const fastest = Math.min(...runs.map((r) => r.timeMs));
  const cuts = divisionCuts(fastest, divisions, splitMs);
  const pots = divisionPots(potCents, divisions);
  const grouped: RunTime[][] = Array.from({ length: divisions }, () => []);
  for (const run of runs) {
    const slot = Math.min(placeInDivision(run.timeMs, cuts), divisions) - 1;
    grouped[slot]?.push(run);
  }
  let rolled = 0;
  const out: DivisionPay[] = [];
  for (let d = 0; d < divisions; d += 1) {
    const group = grouped[d] ?? [];
    const pot = (pots[d] ?? 0) + rolled;
    rolled = 0;
    if (group.length === 0) {
      rolled = pot;
      continue;
    }
    out.push(...payDivision(group, pot, firstPct, `${d + 1}D`));
  }
  if (rolled > 0 && out[0]) out[0] = { ...out[0], moneyCents: out[0].moneyCents + rolled };
  const paid = payoutSum(out);
  if (out[0] && paid !== potCents) out[0] = { ...out[0], moneyCents: out[0].moneyCents + (potCents - paid) };
  return out;
}

export function payoutSum(rows: readonly DivisionPay[]): number {
  return rows.reduce((sum, row) => sum + row.moneyCents, 0);
}

export function necStatus(paidCents: number, thresholdCents: number): "under" | "reportable" {
  return paidCents >= thresholdCents ? "reportable" : "under";
}
