import { MS_PER_SECOND } from "../../../core/config/units.ts";
import { GAP_MS, GLITCH_MPS, gaitFor, haversine, type Gait, type Pt } from "./track-math.ts";

export const REPLAY_NORMAL = 1;
export const REPLAY_FAST = 10;
export const REPLAY_FASTEST = 30;
export const REPLAY_SPEEDS = [REPLAY_NORMAL, REPLAY_FAST, REPLAY_FASTEST] as const;

export type Moment = { at: [number, number]; mps: number; gait: Gait };

/** Where the horse was, how fast and in which gait, ms after the first point. A pause or lost signal reads as standing still. */
export function atMs(pts: readonly Pt[], ms: number): Moment | null {
  const first = pts[0], last = pts[pts.length - 1];
  if (!first || !last) return null;
  const t = first[2] + Math.min(Math.max(ms, 0), last[2] - first[2]);
  // Binary search for the first point at or after t.
  let lo = 1, hi = pts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((pts[mid] ?? last)[2] < t) lo = mid + 1; else hi = mid;
  }
  const a = pts[lo - 1] ?? first, b = pts[lo] ?? a;
  const dt = b[2] - a[2];
  const v = dt > 0 && dt <= GAP_MS ? haversine(a, b) / (dt / MS_PER_SECOND) : 0;
  const mps = v > GLITCH_MPS ? 0 : v;
  const f = dt > GAP_MS ? (t >= b[2] ? 1 : 0) : dt > 0 ? (t - a[2]) / dt : 1;
  return { at: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], mps, gait: gaitFor(mps) };
}
