import { OFFICE_LIMITS, PERCENT_WHOLE } from "../config/office-limits.ts";

export type RunTime = { riderId: string; timeMs: number };

export type DivisionPay = { riderId: string; division: string; place: number; moneyCents: number };

export function divisionCuts(fastestMs: number, divisions: number, splitSeconds: number, msPerSecond: number): number[] {
  const cuts: number[] = [];
  for (let i = 0; i < divisions; i += 1) {
    cuts.push(fastestMs + i * splitSeconds * msPerSecond);
  }
  return cuts;
}

export function placeInDivision(timeMs: number, cuts: readonly number[]): number {
  const idx = cuts.findIndex((cut) => timeMs <= cut);
  return idx === -1 ? cuts.length : idx + 1;
}

export function splitPayouts(
  runs: readonly RunTime[],
  potCents: number,
  firstPct: number,
  divisions: number,
  splitSeconds = OFFICE_LIMITS.dSplitSeconds,
  msPerSecond = OFFICE_LIMITS.msPerSecond,
): DivisionPay[] {
  if (runs.length === 0) return [];
  const fastest = Math.min(...runs.map((r) => r.timeMs));
  const cuts = divisionCuts(fastest, divisions, splitSeconds, msPerSecond);
  const firstCents = Math.floor((potCents * firstPct) / PERCENT_WHOLE);
  const rest = potCents - firstCents;
  const out: DivisionPay[] = [];
  for (let d = 1; d <= divisions; d += 1) {
    const inDiv = runs.filter((r) => placeInDivision(r.timeMs, cuts) === d).sort((a, b) => a.timeMs - b.timeMs);
    inDiv.forEach((run, i) => {
      const money = i === 0 ? firstCents : Math.floor(rest / Math.max(inDiv.length - 1, 1));
      out.push({ riderId: run.riderId, division: `${d}D`, place: i + 1, moneyCents: i === 0 ? money : money });
    });
  }
  return out;
}

export function necStatus(paidCents: number, thresholdCents: number): "under" | "reportable" {
  return paidCents >= thresholdCents ? "reportable" : "under";
}
