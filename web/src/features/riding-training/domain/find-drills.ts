import { DEGREES_PER_HALF_TURN, MS_PER_SECOND } from "../../../core/config/units.ts";
import type { Pt } from "./track-math.ts";
import { flatAround, segmentDist, xyDist, type XY } from "./local-xy.ts";

const STEP_M = 3;
const STILL_MPS = 0.5;
const GAP_MS = 15_000;
/** A step that bends at least this much is turning (a circle of 43 m radius or tighter). */
const TURN_DEG = 4;
/** A bend goes on across this much straight going, when it then keeps turning the same way. */
const BEND_GAP_M = 12;
/** Figure eights and serpentines: the most straight going between one bend and the next. */
const LINK_M = 25;
const CIRCLE_DEG = 330;
const CIRCLE_RADIUS_M = 30;
const HALF_MIN_DEG = 120;
const SERPENTINE_BENDS = 3;
const STRAIGHT_M = 60;
const STRAIGHT_OFF_M = 4;
const FULL_TURN = 360;

export type Shape = "circle" | "figure8" | "serpentine" | "straight";
export type FoundDrill = { shape: Shape; fromMs: number; toMs: number };
type Step = XY & { t: number };
type Bend = { a: number; b: number; turn: number };

/** The path as points an even distance apart, broken where the horse stood or the signal dropped. */
function evenPaths(pts: readonly Pt[]): Step[][] {
  if (!pts.length) return [];
  const to = flatAround(pts[0]!);
  const paths: Step[][] = [];
  let path: Step[] = [];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!, b = pts[i]!, pa = to(a), pb = to(b), dt = b[2] - a[2], d = xyDist(pa, pb);
    if (dt <= 0) continue;
    if (dt > GAP_MS || d / (dt / MS_PER_SECOND) < STILL_MPS) { if (path.length) paths.push(path); path = []; continue; }
    if (!path.length) path.push({ ...pa, t: a[2] });
    for (let last = path[path.length - 1]!, left = xyDist(last, pb); left >= STEP_M; last = path[path.length - 1]!, left = xyDist(last, pb)) {
      const f = STEP_M / left;
      path.push({ x: last.x + (pb.x - last.x) * f, y: last.y + (pb.y - last.y) * f, t: last.t + (b[2] - last.t) * f });
    }
  }
  if (path.length) paths.push(path);
  return paths;
}

const heading = (a: XY, b: XY) => (Math.atan2(b.y - a.y, b.x - a.x) * DEGREES_PER_HALF_TURN) / Math.PI;
const wrap = (deg: number) => ((deg + FULL_TURN + DEGREES_PER_HALF_TURN) % FULL_TURN) - DEGREES_PER_HALF_TURN;

function bends(path: readonly Step[]): Bend[] {
  const out: Bend[] = [];
  for (let i = 1; i < path.length - 1; i++) {
    const d = wrap(heading(path[i]!, path[i + 1]!) - heading(path[i - 1]!, path[i]!));
    if (Math.abs(d) < TURN_DEG) continue;
    const last = out[out.length - 1];
    if (last && Math.sign(last.turn) === Math.sign(d) && (i - last.b) * STEP_M <= BEND_GAP_M) { last.b = i; last.turn += d; }
    else out.push({ a: i, b: i, turn: d });
  }
  // A step or two the other way is GPS wobble, not a bend of its own. Half a step of turning at each end
  // falls between points, so one average step is added back.
  return out.filter((x) => Math.abs(x.turn) >= HALF_MIN_DEG / 2).map((x) => ({ ...x, turn: x.turn * (1 + 1 / (x.b - x.a + 1)) }));
}

function staysPut(path: readonly Step[], x: Bend): boolean {
  const part = path.slice(x.a, x.b + 1);
  const mid = { x: part.reduce((s, p) => s + p.x, 0) / part.length, y: part.reduce((s, p) => s + p.y, 0) / part.length };
  return part.every((p) => xyDist(p, mid) <= CIRCLE_RADIUS_M);
}

function straights(path: readonly Step[]): [number, number][] {
  const out: [number, number][] = [];
  const need = Math.ceil(STRAIGHT_M / STEP_M);
  const fits = (a: number, b: number) => path.slice(a, b + 1).every((p) => segmentDist(p, path[a]!, path[b]!) <= STRAIGHT_OFF_M) && xyDist(path[a]!, path[b]!) >= (b - a) * STEP_M - STEP_M * 2;
  for (let a = 0; a + need < path.length;) {
    let b = a + need;
    if (!fits(a, b)) { a++; continue; }
    while (b + 1 < path.length && fits(a, b + 1)) b++;
    out.push([a, b]);
    a = b;
  }
  return out;
}

/** Circles, figure eights, serpentines and straight lines in a route. When it isn't clear, nothing is said. */
export function findDrills(pts: readonly Pt[]): FoundDrill[] {
  const found: FoundDrill[] = [];
  for (const path of evenPaths(pts)) {
    const list = bends(path);
    const say = (shape: Shape, a: number, b: number) => found.push({ shape, fromMs: Math.round(path[a]!.t), toMs: Math.round(path[b]!.t) });
    const circle = (x: Bend) => Math.abs(x.turn) >= CIRCLE_DEG && staysPut(path, x);
    const half = (x: Bend) => Math.abs(x.turn) >= HALF_MIN_DEG && Math.abs(x.turn) < CIRCLE_DEG;
    const linked = (x: Bend, y: Bend) => Math.sign(x.turn) !== Math.sign(y.turn) && (y.a - x.b) * STEP_M <= LINK_M;
    const used: [number, number][] = [];
    for (let i = 0; i < list.length; i++) {
      const x = list[i]!, next = list[i + 1];
      if (circle(x)) {
        const eight = next && circle(next) && linked(x, next);
        const end = eight ? next : x;
        say(eight ? "figure8" : "circle", x.a, end.b);
        used.push([x.a, end.b]);
        if (eight) i++;
      } else if (half(x)) {
        let j = i;
        while (list[j + 1] && half(list[j + 1]!) && linked(list[j]!, list[j + 1]!)) j++;
        if (j - i + 1 >= SERPENTINE_BENDS) { say("serpentine", x.a, list[j]!.b); used.push([x.a, list[j]!.b]); i = j; }
      }
    }
    for (const [a, b] of straights(path)) if (!used.some(([x, y]) => a < y && b > x)) say("straight", a, b);
  }
  return found.sort((a, b) => a.fromMs - b.fromMs);
}
