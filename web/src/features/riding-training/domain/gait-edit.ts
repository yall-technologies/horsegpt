import type { Gaits } from "./track-math.ts";
import { SEC_PER_MINUTE } from "./measures.ts";

// The rider's own minutes in each gait, for when GPS got it wrong. The GPS numbers are never overwritten.

export const EDIT_GAITS = [["walk_s", "Walk"], ["trot_s", "Trot"], ["canter_s", "Canter"], ["gallop_s", "Gallop"]] as const;
/** A ride's minutes are rounded, and pauses blur the edges: the gaits may add up to this much more. */
export const GAIT_SLACK_S = 90;

export const shownGaits = (l: { gaits: Gaits | null; gait_edit: Gaits | null }): Gaits | null => l.gait_edit ?? l.gaits;

/** Checks the rider's numbers (whole seconds for each gait) against how long the ride was. Standing time is kept as GPS had it. */
export function checkGaitEdit(v: Partial<Record<string, number>>, rideMinutes: number | null, was: Gaits | null): { ok: true; gaits: Gaits } | { ok: false; message: string } {
  const out: Gaits = { walk_s: 0, trot_s: 0, canter_s: 0, gallop_s: 0, ...(was?.stand_s !== undefined && { stand_s: was.stand_s }) };
  let total = 0;
  for (const [key, label] of EDIT_GAITS) {
    const n = v[key];
    if (n === undefined || !Number.isInteger(n) || n < 0) return { ok: false, message: `${label}: enter whole minutes and seconds, 0 or more.` };
    out[key] = n;
    total += n;
  }
  if (rideMinutes === null) return { ok: false, message: "This ride has no length saved. Add its minutes first." };
  if (total > rideMinutes * SEC_PER_MINUTE + GAIT_SLACK_S) return { ok: false, message: `The gaits add up to more than the ride, which was ${rideMinutes} minutes.` };
  return { ok: true, gaits: out };
}
