
const IMPACT_G = 3;
const STILL_WITHIN_G = 0.12;
const GIVE_UP_MS = 15_000;

// ---- fall detection ---------------------------------------------------------

// A hard hit (over about 3 g) followed by about 30 seconds of the phone lying still.
// Phones report acceleration including gravity in m/s² (1 g = 9.80665 m/s²).
export const G = 9.80665;
export const FALL_IMPACT = IMPACT_G * G;
export const STILL_MS = 30_000;
/** "Still" = within this much of 1 g in every reading. */
export const STILL_TOL = STILL_WITHIN_G * G;

export type FallState = { impactAt: number | null; stillSince: number | null };
export const newFallState = (): FallState => ({ impactAt: null, stillSince: null });

/** Feed one motion reading (magnitude in m/s², time in ms). stillMs: how long lying still counts, set by Admin. Returns true when a fall should be asked about. */
export function fallStep(s: FallState, mag: number, t: number, stillMs = STILL_MS): boolean {
  if (mag >= FALL_IMPACT) { s.impactAt = t; s.stillSince = null; return false; }
  if (s.impactAt == null) return false;
  if (Math.abs(mag - G) <= STILL_TOL) {
    if (s.stillSince == null) s.stillSince = t;
    if (t - s.stillSince >= stillMs) { s.impactAt = null; s.stillSince = null; return true; }
  } else {
    s.stillSince = null;
    // Still moving 15 s after the hit: the rider is up (or still riding), forget it.
    if (t - s.impactAt > GIVE_UP_MS) s.impactAt = null;
  }
  return false;
}
