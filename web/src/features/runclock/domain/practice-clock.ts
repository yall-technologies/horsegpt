import { CLOCK_LIMITS } from "../config/clock-limits.ts";

export function formatRun(ms: number): string {
  const seconds = ms / CLOCK_LIMITS.msPerSecond;
  return seconds.toFixed(CLOCK_LIMITS.splitDigits);
}

export function splitDelta(totalMs: number, splitMs: number): number {
  return totalMs - splitMs;
}
