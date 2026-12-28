import { MS_PER_SECOND } from "../../../core/config/units.ts";
import { haversine, rideStats, type Pt } from "./track-math.ts";
import { MPS_TO_MPH } from "./ride-words.ts";

/** Staying this close to one spot counts as standing still (phone GPS wanders this much). */
const STILL_M = 12;
/** A place is left only once this far past its edge, so GPS wobble on the line doesn't cut the ride. */
const LEAVE_FACTOR = 1.25;
/** Stops shorter than this in the middle of a drive (a light, a gate) stay part of the drive. */
const DRIVE_JOIN_MS = 120_000;
const DRIVE_MIN_MS = 20_000;
const MIN_BLOCK_MS = 60_000;
const MIN_BLOCK_M = 30;

export type SplitPlace = { id: string; lat: number; lng: number; radiusM: number };
export type Block = { from: number; to: number; driving: boolean };
export type SplitRules = { pauseMs: number; places: readonly SplitPlace[]; outlierMph: number };

const at = (pts: readonly Pt[], i: number) => pts[i]!;

/** Stretches faster than any horse, as [first point, last point]. */
function drives(pts: readonly Pt[], limitMps: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 1; i < pts.length; i++) {
    const dt = at(pts, i)[2] - at(pts, i - 1)[2];
    if (dt <= 0 || haversine(at(pts, i - 1), at(pts, i)) / (dt / MS_PER_SECOND) <= limitMps) continue;
    const last = out[out.length - 1];
    if (last && at(pts, i - 1)[2] - at(pts, last[1])[2] < DRIVE_JOIN_MS) last[1] = i;
    else out.push([i - 1, i]);
  }
  return out.filter(([a, b]) => at(pts, b)[2] - at(pts, a)[2] >= DRIVE_MIN_MS);
}

/** Stretches of standing still at least as long as the pause, as [first point, last point]. */
function stills(pts: readonly Pt[], pauseMs: number): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length - 1;) {
    let j = i + 1;
    while (j < pts.length && haversine(at(pts, i), at(pts, j)) <= STILL_M) j++;
    if (at(pts, j - 1)[2] - at(pts, i)[2] >= pauseMs) { out.push([i, j - 1]); i = j - 1; } else i++;
  }
  return out;
}

/** The points where the track goes into or out of a saved place. */
function placeCuts(pts: readonly Pt[], places: readonly SplitPlace[]): Set<number> {
  const cuts = new Set<number>();
  let inside: SplitPlace | null = null;
  pts.forEach((p, i) => {
    const far = (s: SplitPlace) => haversine([s.lng, s.lat], p);
    const next: SplitPlace | null = inside && far(inside) <= inside.radiusM * LEAVE_FACTOR ? inside : places.find((s) => far(s) <= s.radiusM) ?? null;
    if (i && next?.id !== inside?.id) cuts.add(i);
    inside = next;
  });
  return cuts;
}

/**
 * Cuts a long track into likely rides: a new block after standing still (or no signal) for the pause,
 * going into or out of a saved place, and around driving. breaks: points where the tracker was paused.
 */
export function suggestBlocks(pts: readonly Pt[], breaks: readonly number[], rules: SplitRules): Block[] {
  const drive = new Set<number>(), skip = new Set<number>();
  // A "step" i is the move from point i - 1 to point i.
  for (const [a, b] of drives(pts, rules.outlierMph / MPS_TO_MPH)) for (let i = a + 1; i <= b; i++) drive.add(i);
  for (const [a, b] of stills(pts, rules.pauseMs)) for (let i = a + 1; i <= b; i++) skip.add(i);
  // No signal (or paused) for that long cuts too.
  for (let i = 1; i < pts.length; i++) if (at(pts, i)[2] - at(pts, i - 1)[2] >= rules.pauseMs) skip.add(i);
  const cuts = placeCuts(pts, rules.places);
  const blocks: Block[] = [];
  let open: Block | null = null;
  for (let i = 1; i < pts.length; i++) {
    const driving = drive.has(i);
    if (!driving && skip.has(i)) { open = null; continue; }
    if (open && open.driving === driving && (driving || !cuts.has(i - 1))) open.to = i;
    else blocks.push((open = { from: i - 1, to: i, driving }));
  }
  return blocks.filter((b) => b.driving || (at(pts, b.to)[2] - at(pts, b.from)[2] >= MIN_BLOCK_MS && blockStats(pts, b, breaks, rules.pauseMs).distanceM >= MIN_BLOCK_M));
}

/** The points of one block, with the pauses inside it, ready to save as a ride. */
export function blockPoints(pts: readonly Pt[], b: Pick<Block, "from" | "to">, breaks: readonly number[], pauseMs: number) {
  const points = pts.slice(b.from, b.to + 1);
  const inner = breaks.filter((i) => i > b.from && i <= b.to).map((i) => i - b.from);
  const out = new Set(inner);
  let activeMs = 0;
  for (let i = 1; i < points.length; i++) {
    const dt = points[i]![2] - points[i - 1]![2];
    if (!out.has(i) && dt < pauseMs) activeMs += dt;
  }
  return { points, breaks: inner, activeMs };
}

export function blockStats(pts: readonly Pt[], b: Pick<Block, "from" | "to">, breaks: readonly number[], pauseMs: number) {
  const s = blockPoints(pts, b, breaks, pauseMs);
  return { startMs: at(pts, b.from)[2], endMs: at(pts, b.to)[2], activeMs: s.activeMs, distanceM: rideStats(s.points, s.breaks).distanceM };
}

/** The first point of a block at or after a time, never its two ends. null when the block is too short to cut. */
function indexIn(pts: readonly Pt[], from: number, to: number, ms: number): number | null {
  if (to - from < 2) return null;
  let i = from + 1;
  while (i < to - 1 && at(pts, i)[2] < ms) i++;
  return i;
}

/** Moves the cut between block k and the next one by some time (negative: earlier). */
export function moveCut<B extends Block>(blocks: readonly B[], pts: readonly Pt[], k: number, byMs: number): B[] {
  const a = blocks[k], b = blocks[k + 1];
  if (!a || !b) return [...blocks];
  const i = indexIn(pts, a.from, b.to, at(pts, b.from)[2] + byMs);
  if (i === null) return [...blocks];
  return blocks.map((x, n) => (n === k ? { ...a, to: i } : n === k + 1 ? { ...b, from: i } : x));
}

export function joinNext<B extends Block>(blocks: readonly B[], k: number): B[] {
  const a = blocks[k], b = blocks[k + 1];
  if (!a || !b) return [...blocks];
  return [...blocks.slice(0, k), { ...a, to: b.to, driving: a.driving && b.driving }, ...blocks.slice(k + 2)];
}

export function splitAt<B extends Block>(blocks: readonly B[], pts: readonly Pt[], k: number, atMs: number): B[] {
  const a = blocks[k];
  if (!a || atMs <= at(pts, a.from)[2] || atMs >= at(pts, a.to)[2]) return [...blocks];
  const i = indexIn(pts, a.from, a.to, atMs);
  if (i === null) return [...blocks];
  return [...blocks.slice(0, k), { ...a, to: i }, { ...a, from: i }, ...blocks.slice(k + 1)];
}
