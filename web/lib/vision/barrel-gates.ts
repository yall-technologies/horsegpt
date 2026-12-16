// Barrel ENTRANCE and EXIT from the video, the way the hand-timed Castle Rock key does it.
//
// Gate = the upright line through the barrel in the picture (the plane through the camera and the barrel),
// carried with the camera as it pans. Entrance = the horse's front edge crossing that line on the way into the
// turn; exit = its front edge crossing it on the way out. The barrel's turn time is the middle of the two, so
// the splits keep their old meaning (start -> turn 1 -> turn 2 -> turn 3 -> finish).
//
// The horse is found by a horse detector (YOLOX-Tiny, Apache-2.0, COCO class "horse") run in the browser
// only on the frames near each barrel the member tapped. The front edge is the side of the horse's box it is
// moving toward. Each crossing is placed between two real frames by straight-line math, like the timer line.
// Checked on the two Castle Rock runs (Addie IMG_5459, Vanna IMG_5458) against key_v7.1: see the PR notes.
// This file is pure math so it can be unit-tested; the browser part is components/video/barrel-detect.ts.

export const HORSE_CLASS = 17; // COCO "horse"
export const YOLOX_STRIDES = [8, 16, 32] as const;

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
      const o = k * 85;
      const score = out[o + 4] * out[o + 5 + cls];
      if (!(score >= minScore)) continue;
      const cx = (out[o] + gx) * st, cy = (out[o + 1] + gy) * st, w = Math.exp(out[o + 2]) * st, h = Math.exp(out[o + 3]) * st;
      boxes.push({ x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2, score });
    }
  }
  return boxes.sort((a, b) => b.score - a.score);
}

/** The horse to follow: near where it was last frame, otherwise the most certain one. */
export function pickHorse(boxes: Box[], prevCx: number | null, scale: number): Box | null {
  if (!boxes.length) return null;
  if (prevCx == null) return boxes[0];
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
 * Honest ± for one entrance or exit: the worst miss measured against the hand-timed Castle Rock key on the
 * preview (Dec 16, Addie, phone + laptop: barrel 3 exit 0.166 s early; most crossings within 0.03 s).
 */
export const GATE_PM_S = 0.17;

/**
 * Front-edge crossings of the barrel line: the right edge crossing it while the horse moves right, or the left
 * edge while it moves left. The entrance/exit pair is the two crossings in a row, 0.4 to 2.5 s apart, whose middle
 * is nearest the moment the member tapped the barrel.
 */
export function gatesFromRows(rows: GateRow[], tapT: number): BarrelGates {
  const lead: Gate[] = [];
  for (let j = 1; j < rows.length; j++) {
    const a = rows[j - 1], c = rows[j];
    const dt = c.t - a.t;
    if (!(dt > 0) || dt > MAX_GAP_S) continue;
    const pm = Math.max(GATE_PM_S, dt / 2);
    if (a.R < 0 && c.R >= 0) lead.push({ t: a.t + (-a.R / (c.R - a.R)) * dt, plusMinus: pm });
    if (a.L > 0 && c.L <= 0) lead.push({ t: a.t + (a.L / (a.L - c.L)) * dt, plusMinus: pm });
  }
  lead.sort((p, q) => p.t - q.t);
  let best = Infinity, entrance: Gate | undefined, exit: Gate | undefined;
  for (let j = 1; j < lead.length; j++) {
    const d = lead[j].t - lead[j - 1].t;
    if (d < MIN_TURN_S || d > MAX_TURN_S) continue;
    const s = Math.abs(tapT - (lead[j].t + lead[j - 1].t) / 2);
    if (s < best) { best = s; entrance = lead[j - 1]; exit = lead[j]; }
  }
  if (!entrance || !exit) return { found: false, t: tapT, plusMinus: MAX_TURN_S, note: "The horse's front edge wasn't seen going in and out past this barrel." };
  return { found: true, entrance, exit, t: (entrance.t + exit.t) / 2, plusMinus: Math.hypot(entrance.plusMinus, exit.plusMinus) / 2 };
}
