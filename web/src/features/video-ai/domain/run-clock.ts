// Run clock: times a barrel run from the video itself, frame by frame. Pure math, no browser or server calls,
// so the same code runs on the phone, on the laptop and in the unit tests.
//
// How it works (the same rule the barrel-analytics answer key uses):
//  1. Every real frame of the video comes in small and grey, with its own timestamp from the video file.
//  2. The camera follows the horse (pans, zooms). Between each pair of frames we measure how the background
//     moved (shift + zoom) from a grid of small patches, ignoring the patches the horse is in.
//  3. With the camera motion taken out, what still moved is the horse and rider. The biggest moving shape is the horse.
//  4. The member marks the timer line once near the start and once near the finish (two taps each). The marks
//     ride along with the camera motion, so the line stays on the same spot in the arena.
//  5. The clock starts when the front edge of the horse (the nose) first crosses the line going in, and stops
//     when it crosses back coming home. The moment is placed BETWEEN the two real frames by straight-line math
//     on the nose's distance to the line (no made-up in-between frames).
//  6. Barrels: the member taps each barrel once; its time is when the horse is closest to it (the turn).
//     That is coarser than the line, so it carries a bigger +/-.

import { need } from "../../../core/data/need.ts";
import { type Frame, IDENTITY, type Motion, type Pt, apply, cameraMotion, carry, half } from "./run-clock-motion.ts";
import { type Blob, movingBlob } from "./run-clock-blob.ts";

/** The nose is looked for in this band of the horse's height, from the top. */
const HEAD_FROM = 0.2, HEAD_TO = 0.72, EDGE_POINTS_LEAST = 5;
/** The few points furthest out are dust or a hat: one in this many is left off, up to the most. */
const TRIM_MOST = 3, TRIM_PART = 50;
const ALONG_LINE = 0.15, STEPS_LEAST = 3, STILL_PX = 0.2, BLOB_LEAST_PX = 40;
/** A frame shown twice: every 7th pixel is compared, and this much change on average makes it a new one. */
const SAMPLE_EVERY = 7, CHANGED_LEAST = 0.3;
const NEAR_MARK_S = 0.7, FIT_FRAMES_LEAST = 5, SAME_CROSSING_S = 0.1, AGREE_LEAST = 3;
/** Turns a middle distance from the middle into a standard spread. */
const MAD_TO_SPREAD = 1.4826;
export { greyArea, cameraMotion, apply, invert, carry } from "./run-clock-motion.ts";
export type { Pt, Frame, Motion } from "./run-clock-motion.ts";
export { movingBlob } from "./run-clock-blob.ts";
export type { Blob } from "./run-clock-blob.ts";

export type LineMark = { frame: number; a: Pt; b: Pt }; // two points on the timer line in one frame
export type Crossing = { t: number; frameBefore: number; plusMinus: number; found: boolean; note?: string };

export function side(a: Pt, b: Pt, p: Pt): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  return (dx * (p.y - a.y) - dy * (p.x - a.x)) / len;
}

/**
 * The horse's nose: the front point along direction u, looking only at the band of rows where a galloping
 * horse's head is (below the rider's hat, above the knees), so a reaching front leg or the rider's arm isn't
 * taken for the nose. Ignores the 3 most extreme pixels (noise).
 */
export function frontPoint(blob: Blob, w: number, u: Pt): Pt {
  const tall = Math.max(1, blob.bot - blob.top);
  const yLo = blob.top + HEAD_FROM * tall, yHi = blob.top + HEAD_TO * tall;
  const idx: number[] = [];
  for (const i of blob.pts) { const y = (i / w) | 0; if (y >= yLo && y <= yHi) idx.push(i); }
  const use = idx.length >= EDGE_POINTS_LEAST ? idx : Array.from(blob.pts);
  const n = use.length;
  const proj = use.map((i) => (i % w) * u.x + ((i / w) | 0) * u.y);
  const sorted = [...proj].sort((p, q) => p - q);
  const trim = Math.min(TRIM_MOST, Math.floor(n / TRIM_PART));
  const cut = sorted[n - 1 - trim] ?? 0;
  // average the pixels at the very front (within 1 px of the cut) for a steadier point
  let sx = 0, sy = 0, c = 0;
  for (let k = 0; k < n; k++) if ((proj[k] ?? 0) <= cut && (proj[k] ?? 0) >= cut - 1) { const i = use[k] ?? 0; sx += i % w; sy += (i / w) | 0; c++; }
  return { x: sx / c, y: sy / c };
}

/** How far point f has gone past the line a-b, measured along the direction of travel u (pixels; >0 = past). */
export function pastLine(a: Pt, b: Pt, f: Pt, u: Pt): number | null {
  const ex = b.x - a.x, ey = b.y - a.y;
  const den = u.x * ey - u.y * ex; // cross(u, e)
  if (Math.abs(den) < ALONG_LINE * Math.hypot(ex, ey)) return null; // moving almost along the line: no clean crossing
  const lambda = ((a.x - f.x) * ey - (a.y - f.y) * ex) / den; // f + lambda*u lies on the line
  return -lambda;
}

/** The horse's direction across the picture, with the camera motion taken out (median over the frames given). */
export function travelDirection(tr: Track, lo: number, hi: number): Pt | null {
  const vx: number[] = [], vy: number[] = [];
  for (let i = Math.max(lo, 2); i <= hi; i++) {
    const b0 = tr.blobs[i - 1], b1 = tr.blobs[i];
    if (!b0 || !b1) continue;
    const moved = apply(need(tr.motions[i], "tr.motions[i]"), { x: b0.cx, y: b0.cy });
    vx.push(b1.cx - moved.x); vy.push(b1.cy - moved.y);
  }
  if (vx.length < STEPS_LEAST) return null;
  const med = (v: number[]) => [...v].sort((p, q) => p - q)[Math.floor(v.length / 2)] ?? 0;
  const x = med(vx), y = med(vy), len = Math.hypot(x, y);
  return len > STILL_PX ? { x: x / len, y: y / len } : null;
}

// ---- the run ------------------------------------------------------------------------------------------
export type Track = { motions: Motion[]; blobs: (Blob | null)[] };

/** Adds frame i (i >= 1) to the track: camera motion from frame i-1, then the horse. Lets a page work in small steps. */
export function trackStep(tr: Track, frames: Frame[], i: number, w: number, h: number): void {
  const m = cameraMotion(need(frames[i - 1], "frames[i - 1]").g, need(frames[i], "frames[i]").g, w, h);
  tr.motions[i] = m;
  const last = tr.blobs[i - 1] ?? (i >= 2 ? tr.blobs[i - 2] : null) ?? null;
  tr.blobs[i] = movingBlob(need(frames[i - 1], "frames[i - 1]").g, need(frames[i], "frames[i]").g, w, h, m, BLOB_LEAST_PX, last ? apply(m, { x: last.cx, y: last.cy }) : null);
}

export const newTrack = (): Track => ({ motions: [IDENTITY], blobs: [null] });

/** Drops frames that repeat the one before (screen recordings at 60 fps of 30 fps video). */
export function dropRepeats(frames: Frame[]): Frame[] {
  return frames.filter((f, i) => {
    if (i === 0) return true;
    const p = need(frames[i - 1], "frames[i - 1]").g;
    let s = 0, n = 0;
    for (let k = 0; k < f.g.length; k += SAMPLE_EVERY) { s += Math.abs((f.g[k] ?? 0) - (p[k] ?? 0)); n++; }
    return s / n > CHANGED_LEAST && f.t > need(frames[i - 1], "frames[i - 1]").t;
  });
}

/**
 * Time the horse's front edge crossing the line near `mark`. dir = +1: going in (start), the front edge is the
 * horse's most-forward pixel and it crosses from the alley side to the arena side. dir = -1: coming home.
 * The arena side is the side the horse is on most of the run (worked out by the caller).
 */
export function lineCrossing(frames: Frame[], tr: Track, w: number, mark: LineMark, windowS = 2.0): Crossing & { dir?: Pt } {
  const t0 = need(frames[mark.frame], "frames[mark.frame]").t;
  let lo = mark.frame, hi = mark.frame;
  while (lo > 1 && t0 - need(frames[lo - 1], "frames[lo - 1]").t <= windowS) lo--;
  while (hi < frames.length - 1 && need(frames[hi + 1], "frames[hi + 1]").t - t0 <= windowS) hi++;
  const A = carry(tr.motions, mark.frame, mark.a, lo, hi);
  const B = carry(tr.motions, mark.frame, mark.b, lo, hi);
  // which way the horse is going across the picture near this mark (start: in, finish: home)
  const near = (s: number) => { let i = mark.frame; while (i > lo && t0 - need(frames[i - 1], "frames[i - 1]").t <= s) i--; let j = mark.frame; while (j < hi && need(frames[j + 1], "frames[j + 1]").t - t0 <= s) j++; return [i, j]; };
  const [nlo = 0, nhi = 0] = near(NEAR_MARK_S);
  const u = travelDirection(tr, nlo, nhi);
  if (!u) return { t: t0, frameBefore: mark.frame, plusMinus: windowS, found: false, note: "The horse wasn't seen moving near this mark." };
  // d(i) = how far the horse's front point (the nose, galloping) is past the line along its direction of travel
  const d: (number | null)[] = [];
  for (let i = lo; i <= hi; i++) {
    const blob = tr.blobs[i];
    d.push(blob ? pastLine(A.get(i)!, B.get(i)!, frontPoint(blob, w, u), u) : null);
  }
  // The nose's distance past the line jitters from frame to frame (which pixel is "the nose" changes, and on a
  // shallow line a 1-pixel height change moves it a lot), so we fit a straight line through d(t) over a short
  // stretch of REAL frames (robust: median of pairwise slopes) and take where that fit reaches zero.
  const pts: { t: number; d: number }[] = [];
  for (let k = 0; k < d.length; k++) if (d[k] !== null) pts.push({ t: need(frames[lo + k], "frames[lo + k]").t, d: d[k]! });
  const half = 0.2; // seconds each side: about 6 frames at 30 fps
  const found: { t: number; pm: number; n: number }[] = [];
  for (const c of pts) {
    const win = pts.filter((p) => Math.abs(p.t - c.t) <= half);
    if (win.length < FIT_FRAMES_LEAST) continue;
    const slopes: number[] = [];
    for (let i = 0; i < win.length; i++) for (let j = i + 1; j < win.length; j++) slopes.push((need(win[j], "win[j]").d - need(win[i], "win[i]").d) / (need(win[j], "win[j]").t - need(win[i], "win[i]").t));
    const beta = median(slopes);
    if (!(beta > 0)) continue; // must be moving toward and past the line
    const alpha = median(win.map((p) => p.d - beta * p.t));
    const tz = -alpha / beta;
    if (Math.abs(tz - c.t) > half / 2) continue; // only trust a fit near its own middle
    const res = win.map((p) => Math.abs(p.d - (alpha + beta * p.t)));
    const mad = median(res) * MAD_TO_SPREAD;
    // 95% +/-: the fit's spread turned into seconds, never less than the half-frame of straight-line math
    const step = (need(win[win.length - 1], "win[win.length - 1]").t - need(win[0], "win[0]").t) / (win.length - 1);
    found.push({ t: tz, pm: Math.max(step / 2, (2 * mad) / beta / Math.sqrt(win.length / 2)), n: win.length });
  }
  if (!found.length) return { t: t0, frameBefore: mark.frame, plusMinus: windowS, found: false, note: "The horse's front edge wasn't seen crossing the line near this mark." };
  // group the fits that agree (within 0.1 s); the group nearest the mark is the crossing
  found.sort((p, q) => p.t - q.t);
  const groups: typeof found[] = [];
  for (const f of found) { const g = groups[groups.length - 1]; if (g && f.t - need(g[g.length - 1], "g[g.length - 1]").t <= SAME_CROSSING_S) g.push(f); else groups.push([f]); }
  groups.sort((g1, g2) => Math.abs(median(g1.map((f) => f.t)) - t0) - Math.abs(median(g2.map((f) => f.t)) - t0));
  const g = need(groups[0], "groups[0]");
  const t = median(g.map((f) => f.t));
  const pm = median(g.map((f) => f.pm));
  let frameBefore = lo;
  while (frameBefore + 1 <= hi && need(frames[frameBefore + 1], "frames[frameBefore + 1]").t <= t) frameBefore++;
  return { t, frameBefore, plusMinus: pm, found: true, dir: u, ...(g.length < AGREE_LEAST ? { note: "Only a short stretch of frames agreed on this crossing; check it." } : {}) };
}

function median(v: number[]): number {
  const s = [...v].sort((p, q) => p - q);
  const m = s.length >> 1;
  return s.length % 2 ? (s[m] ?? 0) : ((s[m - 1] ?? 0) + (s[m] ?? 0)) / 2;
}
