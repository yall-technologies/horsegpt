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

import { need } from "../../src/core/data/need.ts";
import { type Frame, IDENTITY, type Motion, type Pt, apply, cameraMotion, carry, half } from "./run-clock-motion.ts";
import { type Blob, movingBlob } from "./run-clock-blob.ts";
export { greyArea, cameraMotion, apply, invert, carry } from "./run-clock-motion.ts";
export type { Pt, Frame, Motion } from "./run-clock-motion.ts";
export { movingBlob } from "./run-clock-blob.ts";
export type { Blob } from "./run-clock-blob.ts";

export type LineMark = { frame: number; a: Pt; b: Pt }; // two points on the timer line in one frame
export type BarrelMark = { frame: number; p: Pt };
export type Crossing = { t: number; frameBefore: number; plusMinus: number; found: boolean; note?: string };
export type BarrelTime = { t: number; frame: number; plusMinus: number; found: boolean; note?: string };
export type RunResult = {
  start: Crossing; finish: Crossing; barrels: BarrelTime[];
  totalS: number | null; totalPlusMinus: number | null;
  splitsS: number[] | null; // start->B1, B1->B2, B2->B3, B3->finish (seconds)
  fps: number; frames: number;
};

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
  const yLo = blob.top + 0.2 * tall, yHi = blob.top + 0.72 * tall;
  const idx: number[] = [];
  for (const i of blob.pts) { const y = (i / w) | 0; if (y >= yLo && y <= yHi) idx.push(i); }
  const use = idx.length >= 5 ? idx : Array.from(blob.pts);
  const n = use.length;
  const proj = use.map((i) => (i % w) * u.x + ((i / w) | 0) * u.y);
  const sorted = [...proj].sort((p, q) => p - q);
  const trim = Math.min(3, Math.floor(n / 50));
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
  if (Math.abs(den) < 0.15 * Math.hypot(ex, ey)) return null; // moving almost along the line: no clean crossing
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
  if (vx.length < 3) return null;
  const med = (v: number[]) => [...v].sort((p, q) => p - q)[Math.floor(v.length / 2)] ?? 0;
  const x = med(vx), y = med(vy), len = Math.hypot(x, y);
  return len > 0.2 ? { x: x / len, y: y / len } : null;
}

// ---- the run ------------------------------------------------------------------------------------------
export type Track = { motions: Motion[]; blobs: (Blob | null)[] };

/** Adds frame i (i >= 1) to the track: camera motion from frame i-1, then the horse. Lets a page work in small steps. */
export function trackStep(tr: Track, frames: Frame[], i: number, w: number, h: number): void {
  const m = cameraMotion(need(frames[i - 1], "frames[i - 1]").g, need(frames[i], "frames[i]").g, w, h);
  tr.motions[i] = m;
  const last = tr.blobs[i - 1] ?? (i >= 2 ? tr.blobs[i - 2] : null) ?? null;
  tr.blobs[i] = movingBlob(need(frames[i - 1], "frames[i - 1]").g, need(frames[i], "frames[i]").g, w, h, m, 40, last ? apply(m, { x: last.cx, y: last.cy }) : null);
}

export const newTrack = (): Track => ({ motions: [IDENTITY], blobs: [null] });

/** Camera motion and the horse for every frame. frames[0] gets the identity. */
export function track(frames: Frame[], w: number, h: number): Track {
  const tr = newTrack();
  for (let i = 1; i < frames.length; i++) trackStep(tr, frames, i, w, h);
  return tr;
}

/** Drops frames that repeat the one before (screen recordings at 60 fps of 30 fps video). */
export function dropRepeats(frames: Frame[]): Frame[] {
  return frames.filter((f, i) => {
    if (i === 0) return true;
    const p = need(frames[i - 1], "frames[i - 1]").g;
    let s = 0, n = 0;
    for (let k = 0; k < f.g.length; k += 7) { s += Math.abs((f.g[k] ?? 0) - (p[k] ?? 0)); n++; }
    return s / n > 0.3 && f.t > need(frames[i - 1], "frames[i - 1]").t;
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
  const [nlo = 0, nhi = 0] = near(0.7);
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
    if (win.length < 5) continue;
    const slopes: number[] = [];
    for (let i = 0; i < win.length; i++) for (let j = i + 1; j < win.length; j++) slopes.push((need(win[j], "win[j]").d - need(win[i], "win[i]").d) / (need(win[j], "win[j]").t - need(win[i], "win[i]").t));
    const beta = median(slopes);
    if (!(beta > 0)) continue; // must be moving toward and past the line
    const alpha = median(win.map((p) => p.d - beta * p.t));
    const tz = -alpha / beta;
    if (Math.abs(tz - c.t) > half / 2) continue; // only trust a fit near its own middle
    const res = win.map((p) => Math.abs(p.d - (alpha + beta * p.t)));
    const mad = median(res) * 1.4826;
    // 95% +/-: the fit's spread turned into seconds, never less than the half-frame of straight-line math
    const step = (need(win[win.length - 1], "win[win.length - 1]").t - need(win[0], "win[0]").t) / (win.length - 1);
    found.push({ t: tz, pm: Math.max(step / 2, (2 * mad) / beta / Math.sqrt(win.length / 2)), n: win.length });
  }
  if (!found.length) return { t: t0, frameBefore: mark.frame, plusMinus: windowS, found: false, note: "The horse's front edge wasn't seen crossing the line near this mark." };
  // group the fits that agree (within 0.1 s); the group nearest the mark is the crossing
  found.sort((p, q) => p.t - q.t);
  const groups: typeof found[] = [];
  for (const f of found) { const g = groups[groups.length - 1]; if (g && f.t - need(g[g.length - 1], "g[g.length - 1]").t <= 0.1) g.push(f); else groups.push([f]); }
  groups.sort((g1, g2) => Math.abs(median(g1.map((f) => f.t)) - t0) - Math.abs(median(g2.map((f) => f.t)) - t0));
  const g = need(groups[0], "groups[0]");
  const t = median(g.map((f) => f.t));
  const pm = median(g.map((f) => f.pm));
  let frameBefore = lo;
  while (frameBefore + 1 <= hi && need(frames[frameBefore + 1], "frames[frameBefore + 1]").t <= t) frameBefore++;
  return { t, frameBefore, plusMinus: pm, found: true, dir: u, ...(g.length < 3 ? { note: "Only a short stretch of frames agreed on this crossing; check it." } : {}) };
}

function median(v: number[]): number {
  const s = [...v].sort((p, q) => p - q);
  const m = s.length >> 1;
  return s.length % 2 ? (s[m] ?? 0) : ((s[m - 1] ?? 0) + (s[m] ?? 0)) / 2;
}

/** When the horse is closest to the barrel (its turn), within +/-windowS of the frame the barrel was tapped in. */
export function barrelTime(frames: Frame[], tr: Track, w: number, mark: BarrelMark, windowS = 3.0): BarrelTime {
  const t0 = need(frames[mark.frame], "frames[mark.frame]").t;
  let lo = mark.frame, hi = mark.frame;
  while (lo > 1 && t0 - need(frames[lo - 1], "frames[lo - 1]").t <= windowS) lo--;
  while (hi < frames.length - 1 && need(frames[hi + 1], "frames[hi + 1]").t - t0 <= windowS) hi++;
  const P = carry(tr.motions, mark.frame, mark.p, lo, hi);
  let bestD = Infinity, bestI = -1;
  const dist: { i: number; d: number }[] = [];
  for (let i = lo; i <= hi; i++) {
    const blob = tr.blobs[i];
    if (!blob) continue;
    const p = P.get(i)!;
    // nearest horse pixel to the barrel (the turn hugs the barrel; the centre of the horse swings wide)
    let nd = Infinity;
    for (let k = 0; k < blob.pts.length; k += 2) {
      const j = blob.pts[k] ?? 0;
      const dd = Math.hypot((j % w) - p.x, ((j / w) | 0) - p.y);
      if (dd < nd) nd = dd;
    }
    dist.push({ i, d: nd });
    if (nd < bestD) { bestD = nd; bestI = i; }
  }
  if (bestI < 0) return { t: t0, frame: mark.frame, plusMinus: windowS, found: false, note: "The horse wasn't found near this barrel." };
  // In the picture the horse covers the barrel for the whole turn, so "closest" is a stretch of frames, not one.
  // The barrel time is the middle of the unbroken stretch around the closest frame (the turn), +/- half of it.
  const tol = bestD * 1.15 + Math.max(2, w / 80);
  const k0 = dist.findIndex((x) => x.i === bestI);
  let a = k0, b = k0;
  while (a > 0 && need(dist[a - 1], "dist[a - 1]").d <= tol) a--;
  while (b < dist.length - 1 && need(dist[b + 1], "dist[b + 1]").d <= tol) b++;
  const tA = need(frames[need(dist[a], "dist[a]").i], "frames[dist[a].i]").t, tB = need(frames[need(dist[b], "dist[b]").i], "frames[dist[b].i]").t;
  const t = (tA + tB) / 2;
  return { t, frame: need(dist[(a + b) >> 1], "dist[(a + b) >> 1]").i, plusMinus: Math.max(0.05, (tB - tA) / 2), found: true };
}

export function timeRun(frames: Frame[], w: number, h: number, marks: { start: LineMark; finish: LineMark; barrels: BarrelMark[] }, tr?: Track): RunResult {
  const T = tr ?? track(frames, w, h);
  const start = lineCrossing(frames, T, w, marks.start);
  const finish = lineCrossing(frames, T, w, marks.finish);
  const barrels = marks.barrels.map((b) => barrelTime(frames, T, w, b));
  const span = frames.length > 1 ? need(frames[frames.length - 1], "frames[frames.length - 1]").t - need(frames[0], "frames[0]").t : 0;
  const fps = span > 0 ? (frames.length - 1) / span : 0;
  const ok = start.found && finish.found && finish.t > start.t;
  const totalS = ok ? finish.t - start.t : null;
  const totalPlusMinus = ok ? Math.hypot(start.plusMinus, finish.plusMinus) : null;
  let splitsS: number[] | null = null;
  if (ok && barrels.length > 0 && barrels.every((b) => b.found)) {
    const marksT = [start.t, ...barrels.map((b) => b.t), finish.t];
    if (marksT.every((v, i) => i === 0 || v > (marksT[i - 1] ?? 0))) splitsS = marksT.slice(1).map((v, i) => v - (marksT[i] ?? 0));
  }
  return { start, finish, barrels, totalS, totalPlusMinus, splitsS, fps, frames: frames.length };
}
