import { DEGREES_PER_HALF_TURN, MS_PER_SECOND } from "../../../core/config/units.ts";
import type { Pt } from "./track-math.ts";
import { flatAround, xyDist, type XY } from "./local-xy.ts";

/** Faster than this is faster than a walk. */
const WALK_MPS = 2.2;
/** A slow moment shorter than this (a tight turn) doesn't end a run. */
const LULL_MS = 3000;
const STEP_MS = 250;
/** Time kept before the first marker and after the last, for the run in and the run home. */
const RUN_IN_MS = 5000;
/** How close counts as "at" a marker. Wider than a real turn because of GPS error. */
export const BARREL_RADIUS_M = 9;
export const POLE_RADIUS_M = 6;
/** How far the path must swing round a barrel to count as going round it. */
const ROUND_DEG = 150;
const FULL_TURN = 360;

export type RunKind = "barrels" | "poles";
export type Mark = { lat: number; lng: number; name: string };
export type FoundRun = { fromMs: number; toMs: number; seconds: number; order: number[]; closestM: number[]; path: Pt[] };

/** Which kind of run a saved pattern looks for. null: this pattern has no runs to find. */
export const runKindOf = (pattern: string | null | undefined): RunKind | null =>
  pattern === "cloverleaf" ? "barrels" : pattern === "poles" || pattern === "custom" ? "poles" : null;

type Step = XY & { t: number; p: Pt };
type Visit = { mark: number; t: number; near: number; swing: number };

/** The line filled in every quarter second, so a fast pass between two GPS points isn't missed. */
function fill(pts: readonly Pt[], to: (p: Pt) => XY): Step[][] {
  const stretches: Step[][] = [];
  let open: Step[] = [], slowMs = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!, dt = b[2] - a[2], pa = to(a), pb = to(b);
    if (dt <= 0) continue;
    const mps = xyDist(pa, pb) / (dt / MS_PER_SECOND);
    slowMs = mps > WALK_MPS ? 0 : slowMs + dt;
    if (slowMs > LULL_MS || dt > LULL_MS * 2) { if (open.length) stretches.push(open); open = []; continue; }
    if (mps <= WALK_MPS && !open.length) continue;
    const n = Math.max(1, Math.ceil(dt / STEP_MS));
    for (let k = open.length ? 1 : 0; k <= n; k++) {
      const f = k / n, t = a[2] + dt * f;
      open.push({ x: pa.x + (pb.x - pa.x) * f, y: pa.y + (pb.y - pa.y) * f, t, p: [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, t] });
    }
  }
  if (open.length) stretches.push(open);
  return stretches;
}

/** Each time the path came within the radius of a marker: when it was closest, and how far it swung round. */
function visits(path: readonly Step[], marks: readonly XY[], radius: number): Visit[] {
  const out: Visit[] = [];
  marks.forEach((m, mark) => {
    let v: Visit | null = null, last = 0;
    for (const s of path) {
      const d = xyDist(s, m);
      if (d > radius) { v = null; continue; }
      const angle = (Math.atan2(s.y - m.y, s.x - m.x) * DEGREES_PER_HALF_TURN) / Math.PI;
      if (!v) { v = { mark, t: s.t, near: d, swing: 0 }; out.push(v); }
      else v.swing += ((angle - last + FULL_TURN + DEGREES_PER_HALF_TURN) % FULL_TURN) - DEGREES_PER_HALF_TURN;
      if (d < v.near) { v.near = d; v.t = s.t; }
      last = angle;
    }
  });
  return out.sort((a, b) => a.t - b.t);
}

/** The first run in these visits: either barrel 1 or 2 first, then the other, then 3. Poles: all in order. */
function firstRun(seen: readonly Visit[], count: number, kind: RunKind): Visit[] | null {
  const counted = kind === "barrels" ? seen.filter((v) => Math.abs(v.swing) >= ROUND_DEG) : seen;
  const orders = kind === "barrels" && count > 2 ? [[0, 1], [1, 0]].map((two) => [...two, ...Array.from({ length: count - 2 }, (_, i) => i + 2)]) : [Array.from({ length: count }, (_, i) => i)];
  const found = orders.map((order) => {
    const got: Visit[] = [];
    for (const v of counted) if (v.mark === order[got.length]) got.push(v);
    return got.length === count ? got : null;
  }).filter((g): g is Visit[] => g !== null);
  return found.sort((a, b) => a[a.length - 1]!.t - b[b.length - 1]!.t)[0] ?? null;
}

/** Runs at the marked pattern inside one ride, at more than a walk. Times are GPS times. */
export function findRuns(pts: readonly Pt[], marks: readonly Mark[], kind: RunKind, radiusM = kind === "barrels" ? BARREL_RADIUS_M : POLE_RADIUS_M): FoundRun[] {
  if (marks.length < 2 || pts.length < 2) return [];
  const to = flatAround([marks[0]!.lng, marks[0]!.lat]);
  const spots = marks.map((m) => to([m.lng, m.lat]));
  const runs: FoundRun[] = [];
  for (const stretch of fill(pts, to)) {
    let rest = stretch;
    for (;;) {
      const got = firstRun(visits(rest, spots, radiusM), marks.length, kind);
      if (!got) break;
      const fromMs = Math.round(Math.max(rest[0]!.t, got[0]!.t - RUN_IN_MS));
      const toMs = Math.round(Math.min(rest[rest.length - 1]!.t, got[got.length - 1]!.t + RUN_IN_MS));
      const path = rest.filter((s) => s.t >= fromMs && s.t <= toMs);
      runs.push({
        fromMs, toMs, seconds: (toMs - fromMs) / MS_PER_SECOND, order: got.map((v) => v.mark),
        closestM: spots.map((m) => Math.min(...path.map((s) => xyDist(s, m)))),
        path: [path[0]!, ...pts.filter((p) => p[2] > fromMs && p[2] < toMs).map((p) => ({ p })), path[path.length - 1]!].map((s) => s.p),
      });
      rest = rest.filter((s) => s.t > toMs);
      if (!rest.length) break;
    }
  }
  return runs;
}
