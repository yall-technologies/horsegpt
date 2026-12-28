// Show-jumping course: optimum time = track length / speed; time limit = twice that (FEI jumping rules: speed in metres a minute, time allowed
// is the course length divided by the speed, rounded up to the next second; the limit is twice the time allowed).
import { positive } from "./shared.ts";

const SECONDS_PER_MIN = 60;
const LONGEST_M = 10_000;
/** Feet turned into metres leave a trace past the decimal point: 60.0000001 seconds is 60, not 61. */
const HAIR = 1e-9;
export function courseTime(lengthM: number, metresPerMin: number) {
  if (!positive(lengthM) || !positive(metresPerMin) || lengthM > LONGEST_M) return null;
  const allowed = Math.ceil((lengthM / metresPerMin) * SECONDS_PER_MIN - HAIR);
  return { allowed, limit: allowed * 2 };
}
