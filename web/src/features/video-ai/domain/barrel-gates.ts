import { need } from "../../../core/data/need.ts";

const FINE = 8, MIDDLE = 16, COARSE = 32;
/** One row of the model's answer: the box (4 numbers), how sure it is, then a score for each of 80 classes. */
const ROW = 85, HEIGHT_AT = 3, SURE_AT = 4, CLASSES_AT = 5;
const SMOOTH_ROOM = 0.4, EDGE_PART = 0.04, OUTSIDE_COST = 10;
// Barrel ENTRANCE and EXIT from the video, the way a hand-timed key does it.
//
// Gate = the upright line through the barrel in the picture (the plane through the camera and the barrel),
// carried with the camera as it pans. Entrance = the horse's front edge crossing that line on the way into the
// turn; exit = its front edge crossing it on the way out. The barrel's turn time is the middle of the two, so
// the splits keep their old meaning (start -> turn 1 -> turn 2 -> turn 3 -> finish).
//
// The horse is found by a horse detector (YOLOX-Tiny, Apache-2.0, COCO class "horse") run in the browser
// only on the frames near each barrel the member tapped. The front edge is the side of the horse's box it is
// moving toward. Each crossing is placed between two real frames by straight-line math, like the timer line.
// Checked on two real runs against a hand-timed key: see the PR notes.
// This file is pure math so it can be unit-tested; the browser part is components/barrel-detect.ts.

export const HORSE_CLASS = 17; // COCO "horse"
export const YOLOX_STRIDES = [FINE, MIDDLE, COARSE] as const;

export type Box = { x0: number; y0: number; x1: number; y1: number; score: number };

/**
 * Turn the raw YOLOX output (1 x N x 85: cx, cy, w, h as grid offsets, objectness, 80 class scores) for a
 * size x size input into horse boxes in input pixels, best first.
 */
export function decodeYolox(out: ArrayLike<number>, size: number, minScore = 0.05, cls = HORSE_CLASS): Box[] {
  const boxes: Box[] = [];
  let k = 0;
  for (const st of YOLOX_STRIDES) {
    const g = Math.round(size / st);
    for (let gy = 0; gy < g; gy++) for (let gx = 0; gx < g; gx++, k++) {
      const o = k * ROW;
      const score = (out[o + SURE_AT] ?? 0) * (out[o + CLASSES_AT + cls] ?? 0);
      if (!(score >= minScore)) continue;
      const cx = ((out[o] ?? 0) + gx) * st, cy = ((out[o + 1] ?? 0) + gy) * st, w = Math.exp((out[o + 2] ?? 0)) * st, h = Math.exp((out[o + HEIGHT_AT] ?? 0)) * st;
      boxes.push({ x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2, score });
    }
  }
  return boxes.sort((a, b) => b.score - a.score);
}

/** The horse to follow: near where it was last frame, otherwise the most certain one. */
export function pickHorse(boxes: Box[], prevCx: number | null, scale: number): Box | null {
  if (!boxes.length) return null;
  if (prevCx == null) return need(boxes[0], "boxes[0]");
  const cost = (b: Box) => Math.abs((b.x0 + b.x1) / 2 - prevCx) - 200 * scale * b.score;
  return boxes.reduce((a, b) => (cost(b) < cost(a) ? b : a));
}

/** One frame near a barrel: the horse box's left and right edges, measured from the barrel's upright line. */
export type GateRow = { i: number; t: number; L: number; R: number };

export type Gate = { t: number; plusMinus: number };
export type BarrelGates = { found: boolean; entrance?: Gate; exit?: Gate; t: number; plusMinus: number; note?: string };

const MAX_GAP_S = 0.5; // frames with no horse found in between: still placed by straight-line math, with a wider ±
const MIN_TURN_S = 0.4, MAX_TURN_S = 2.5;
/**
 * Honest ± for one entrance or exit: the worst miss measured against a hand-timed key on the
 * preview (Dec 16, Addie + Vanna, phone + laptop). Set from the measurements in the PR notes.
 */
export const GATE_PM_S = 0.1;

/**
 * One-frame spikes removed: when the detector draws one wrong box (its edge lands outside both neighbours'
 * edges by more than 0.4 of the horse's width), that frame's edge is replaced by the middle of its neighbours. Ordinary
 * wobble is kept, so a front edge that only just reaches the line still counts.
 */
export function steadyRows(rows: GateRow[]): GateRow[] {
  const r = [...rows].sort((p, q) => p.t - q.t);
  return r.map((c, j) => {
    const a = r[j - 1], b = r[j + 1];
    if (!a || !b || c.t - a.t > MAX_GAP_S || b.t - c.t > MAX_GAP_S) return c;
    const w = Math.max(1, (a.R - a.L + b.R - b.L) / 2);
    const fix = (pa: number, pc: number, pb: number) =>
      pc < Math.min(pa, pb) - SMOOTH_ROOM * w || pc > Math.max(pa, pb) + SMOOTH_ROOM * w ? (pa + pb) / 2 : pc;
    return { ...c, L: fix(a.L, c.L, b.L), R: fix(a.R, c.R, b.R) };
  });
}

/**
 * Front-edge crossings of the barrel line: the right edge crossing it while the horse moves right, or the left
 * edge while it moves left, after one-frame spikes are removed (the box's middle is not used for direction: when
 * the horse turns toward the camera its box widens one way while its nose moves the other).
 * A crossing is CLEAR when the edge then gets past the line by 4% of the horse's width before coming back; a mere
 * TOUCH (it reaches the line and turns back) is used only when no clear crossing makes a pair around the tap. That
 * keeps a box edge that brushes the line mid-turn (Vanna barrel 3 on a laptop, Dec 16) from being taken as the exit,
 * while a horse that only just reaches the line on the way out (Addie barrel 1) is still timed.
 * The entrance/exit pair is two crossings in a row, 0.4 to 2.5 s apart: the pair the tapped moment falls inside
 * (or nearest to), then the one whose middle is nearest the tap. So the same video gives the same pair whatever
 * frame the member tapped during the turn, on any device.
 */
export function gatesFromRows(rows: GateRow[], tapT: number): BarrelGates {
  const r = steadyRows(rows);
  const clear: Gate[] = [], touch: Gate[] = [];
  // does the edge get past the line by h before coming back across it, from row j on?
  const holds = (j: number, edge: (x: GateRow) => number) => {
    const h = EDGE_PART * Math.max(1, need(r[j], "r[j]").R - need(r[j], "r[j]").L);
    for (let m = j; m < r.length; m++) {
      if (m > j && need(r[m], "r[m]").t - need(r[m - 1], "r[m - 1]").t > MAX_GAP_S) return false;
      const e = edge(need(r[m], "r[m]"));
      if (e >= h) return true;
      if (e < 0) return false;
    }
    return false;
  };
  for (let j = 1; j < r.length; j++) {
    const a = need(r[j - 1], "r[j - 1]"), c = need(r[j], "r[j]");
    const dt = c.t - a.t;
    if (!(dt > 0) || dt > MAX_GAP_S) continue;
    const pm = Math.max(GATE_PM_S, dt / 2);
    if (a.R < 0 && c.R >= 0) (holds(j, (x) => x.R) ? clear : touch).push({ t: a.t + (-a.R / (c.R - a.R)) * dt, plusMinus: pm });
    if (a.L > 0 && c.L <= 0) (holds(j, (x) => -x.L) ? clear : touch).push({ t: a.t + (a.L / (a.L - c.L)) * dt, plusMinus: pm });
  }
  const pick = (lead: Gate[]) => {
    lead.sort((p, q) => p.t - q.t);
    let best: { s: number; inside: boolean; entrance: Gate; exit: Gate } | null = null;
    for (let j = 1; j < lead.length; j++) {
      const i0 = need(lead[j - 1], "lead[j - 1]").t, i1 = need(lead[j], "lead[j]").t, d = i1 - i0;
      if (d < MIN_TURN_S || d > MAX_TURN_S) continue;
      const outside = Math.max(0, i0 - tapT, tapT - i1); // 0 when the tap is inside the turn
      const s = outside * OUTSIDE_COST + Math.abs(tapT - (i0 + i1) / 2);
      if (!best || s < best.s) best = { s, inside: outside === 0, entrance: need(lead[j - 1], "lead[j - 1]"), exit: need(lead[j], "lead[j]") };
    }
    return best;
  };
  const c = pick([...clear]);
  const all = c?.inside ? null : pick([...clear, ...touch]);
  const best = all && (!c || all.s < c.s) ? all : c;
  if (!best) return { found: false, t: tapT, plusMinus: MAX_TURN_S, note: "The horse's front edge wasn't seen going in and out past this barrel." };
  const { entrance, exit } = best;
  return { found: true, entrance, exit, t: (entrance.t + exit.t) / 2, plusMinus: Math.hypot(entrance.plusMinus, exit.plusMinus) / 2 };
}

/**
 * How much the answer moves if the barrel spot was tapped a little to either side (tapPx, in the same pixels as the
 * rows; the app uses 1% of the video's width). The result is the one for the spot as tapped (or, if the horse's front
 * edge only just reaches that line, the nearest shifted spot that finds it), and each crossing's ± is the larger of
 * GATE_PM_S and how far the shifted spots move it. So a barrel where the horse turns toward the camera, and the
 * crossing hangs on a few pixels, shows a wider ± instead of a confident wrong number.
 */
export function gatesWithSpread(rows: GateRow[], tapT: number, tapPx: number): BarrelGates {
  const at = (off: number) => gatesFromRows(off ? rows.map((r) => ({ ...r, L: r.L + off, R: r.R + off })) : rows, tapT);
  const runs = [0, -tapPx, tapPx].map(at);
  const base = runs.find((g) => g.found);
  if (!base || !base.entrance || !base.exit) return need(runs[0], "runs[0]");
  const spread = (pick: (g: BarrelGates) => Gate | undefined, own: Gate) => {
    let pm = own.plusMinus;
    for (const g of runs) { const x = pick(g); if (x) pm = Math.max(pm, Math.abs(x.t - own.t)); }
    return { t: own.t, plusMinus: pm };
  };
  const entrance = spread((g) => g.entrance, base.entrance), exit = spread((g) => g.exit, base.exit);
  return { found: true, entrance, exit, t: (entrance.t + exit.t) / 2, plusMinus: Math.hypot(entrance.plusMinus, exit.plusMinus) / 2 };
}
