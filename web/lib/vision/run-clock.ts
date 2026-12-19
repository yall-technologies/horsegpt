import { need } from "../../src/core/data/need.ts";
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

export type Pt = { x: number; y: number }; // pixels in the analysis frame
export type Frame = { t: number; g: Uint8Array }; // t = seconds on the video's own clock; g = grey pixels, row by row
export type Motion = { s: number; tx: number; ty: number; ok: boolean }; // p_cur = s * p_prev + (tx, ty)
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

const IDENTITY: Motion = { s: 1, tx: 0, ty: 0, ok: true };

// ---- small image helpers ------------------------------------------------------------------------------
/** RGBA picture (w*k by h*k) -> grey w by h, each output pixel the average of its k x k block. */
export function greyArea(px: Uint8ClampedArray, w: number, h: number, k: number): Uint8Array {
  const W = w * k, n = k * k, g = new Uint8Array(w * h);
  const row = new Uint32Array(w);
  for (let y = 0; y < h; y++) {
    row.fill(0);
    for (let dy = 0; dy < k; dy++) {
      let j = ((y * k + dy) * W) * 4;
      for (let x = 0; x < w; x++) {
        let s = 0;
        for (let dx = 0; dx < k; dx++, j += 4) s += (px[j] ?? 0) * 77 + (px[j + 1] ?? 0) * 150 + (px[j + 2] ?? 0) * 29;
        row[x] = (row[x] ?? 0) + s;
      }
    }
    for (let x = 0; x < w; x++) g[y * w + x] = ((row[x] ?? 0) / n + 128) >> 8;
  }
  return g;
}

function half(g: Uint8Array, w: number, h: number): { g: Uint8Array; w: number; h: number } {
  const w2 = w >> 1, h2 = h >> 1;
  const out = new Uint8Array(w2 * h2);
  for (let y = 0; y < h2; y++) {
    const r0 = 2 * y * w, r1 = r0 + w;
    for (let x = 0; x < w2; x++) {
      const i = 2 * x;
      out[y * w2 + x] = ((g[r0 + i] ?? 0) + (g[r0 + i + 1] ?? 0) + (g[r1 + i] ?? 0) + (g[r1 + i + 1] ?? 0) + 2) >> 2;
    }
  }
  return { g: out, w: w2, h: h2 };
}

function blockSad(a: Uint8Array, b: Uint8Array, w: number, x0: number, y0: number, bs: number, dx: number, dy: number): number {
  let s = 0;
  for (let y = 0; y < bs; y++) {
    const ra = (y0 + y) * w + x0, rb = (y0 + y + dy) * w + x0 + dx;
    for (let x = 0; x < bs; x++) { const d = (a[ra + x] ?? 0) - (b[rb + x] ?? 0); s += d < 0 ? -d : d; }
  }
  return s;
}

function blockTexture(a: Uint8Array, w: number, x0: number, y0: number, bs: number): number {
  let s = 0;
  for (let y = 0; y < bs; y++) {
    const r = (y0 + y) * w + x0;
    for (let x = 0; x < bs - 1; x++) { const d = (a[r + x] ?? 0) - (a[r + x + 1] ?? 0); s += d < 0 ? -d : d; }
  }
  for (let y = 0; y < bs - 1; y++) {
    const r = (y0 + y) * w + x0;
    for (let x = 0; x < bs; x++) { const d = (a[r + x] ?? 0) - (a[r + w + x] ?? 0); s += d < 0 ? -d : d; }
  }
  return s / (bs * bs);
}

/** Least squares for p' = s*p + t over matched pairs, dropping outliers (the horse, people) twice. */
function fitSimilarity(src: Pt[], dst: Pt[]): Motion {
  let keep = src.map((_, i) => i);
  let m: Motion = { s: 1, tx: 0, ty: 0, ok: false };
  for (let pass = 0; pass < 4; pass++) {
    if (keep.length < 6) return { ...m, ok: false };
    let mx = 0, my = 0, nx = 0, ny = 0;
    for (const i of keep) { mx += need(src[i], "src[i]").x; my += need(src[i], "src[i]").y; nx += need(dst[i], "dst[i]").x; ny += need(dst[i], "dst[i]").y; }
    const n = keep.length; mx /= n; my /= n; nx /= n; ny /= n;
    let num = 0, den = 0;
    for (const i of keep) {
      const ax = need(src[i], "src[i]").x - mx, ay = need(src[i], "src[i]").y - my;
      num += ax * (need(dst[i], "dst[i]").x - nx) + ay * (need(dst[i], "dst[i]").y - ny);
      den += ax * ax + ay * ay;
    }
    let s = den > 1e-6 ? num / den : 1;
    if (!Number.isFinite(s) || s < 0.8 || s > 1.25) s = 1; // a zoom this fast between two frames is a bad fit
    m = { s, tx: nx - s * mx, ty: ny - s * my, ok: true };
    const res = keep.map((i) => Math.hypot(s * need(src[i], "src[i]").x + m.tx - need(dst[i], "dst[i]").x, s * need(src[i], "src[i]").y + m.ty - need(dst[i], "dst[i]").y));
    const sorted = [...res].sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length / 2)] ?? 0;
    const cut = Math.max(1.5, 2.5 * med);
    const next = keep.filter((_, k) => (res[k] ?? 0) <= cut);
    if (next.length === keep.length) break;
    keep = next;
  }
  return m;
}

/** Shift only (median of the patch moves), unless shift + zoom explains the patches clearly better. */
function bestFit(src: Pt[], dst: Pt[]): Motion {
  if (src.length < 6) return { s: 1, tx: 0, ty: 0, ok: false };
  const dx = src.map((p, i) => need(dst[i], "dst[i]").x - p.x), dy = src.map((p, i) => need(dst[i], "dst[i]").y - p.y);
  const med = (v: number[]) => { const q = [...v].sort((a, b) => a - b); return q[q.length >> 1] ?? 0; };
  const shift: Motion = { s: 1, tx: med(dx), ty: med(dy), ok: true };
  const err = (m: Motion) => med(src.map((p, i) => Math.hypot(m.s * p.x + m.tx - need(dst[i], "dst[i]").x, m.s * p.y + m.ty - need(dst[i], "dst[i]").y)));
  const zoom = fitSimilarity(src, dst);
  return zoom.ok && Math.abs(zoom.s - 1) > 0.002 && err(zoom) < 0.7 * err(shift) ? zoom : shift;
}

/**
 * Camera motion between two grey frames: shift and zoom of the background, measured on a grid of patches
 * (coarse search on a half-size picture, then refined at full size). Patches on the horse disagree with the
 * rest and are thrown out by the fit.
 */
export function cameraMotion(prev: Uint8Array, cur: Uint8Array, w: number, h: number): Motion {
  const P = half(prev, w, h), C = half(cur, w, h);
  const bs = 8, R = 10, step = 10;
  const src: Pt[] = [], guess: Pt[] = [];
  for (let y0 = R; y0 + bs + R < P.h; y0 += step) {
    for (let x0 = R; x0 + bs + R < P.w; x0 += step) {
      if (blockTexture(P.g, P.w, x0, y0, bs) < 4) continue; // flat dirt or sky: nothing to lock onto
      let best = Infinity, bdx = 0, bdy = 0;
      for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
        const s = blockSad(P.g, C.g, P.w, x0, y0, bs, dx, dy);
        if (s < best) { best = s; bdx = dx; bdy = dy; }
      }
      src.push({ x: (x0 + bs / 2) * 2, y: (y0 + bs / 2) * 2 });
      guess.push({ x: bdx * 2, y: bdy * 2 });
    }
  }
  const coarse = bestFit(src, src.map((p, i) => ({ x: p.x + need(guess[i], "guess[i]").x, y: p.y + need(guess[i], "guess[i]").y })));
  if (!coarse.ok) return { ...IDENTITY, ok: false };
  // refine each patch at full size around the coarse prediction (+/-2 px)
  const bsF = 12, r = 2;
  const src2: Pt[] = [], dst2: Pt[] = [];
  for (const p of src) {
    const x0 = Math.round(p.x - bsF / 2), y0 = Math.round(p.y - bsF / 2);
    const px = coarse.s * p.x + coarse.tx, py = coarse.s * p.y + coarse.ty;
    const ox = Math.round(px - p.x), oy = Math.round(py - p.y);
    if (x0 + ox - r < 0 || y0 + oy - r < 0 || x0 + ox + bsF + r >= w || y0 + oy + bsF + r >= h) continue;
    if (x0 < 0 || y0 < 0 || x0 + bsF >= w || y0 + bsF >= h) continue;
    let best = Infinity, bdx = 0, bdy = 0;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const s = blockSad(prev, cur, w, x0, y0, bsF, ox + dx, oy + dy);
      if (s < best) { best = s; bdx = dx; bdy = dy; }
    }
    src2.push(p);
    dst2.push({ x: p.x + ox + bdx, y: p.y + oy + bdy });
  }
  const fine = bestFit(src2, dst2);
  return fine.ok ? fine : coarse;
}

export const apply = (m: Motion, p: Pt): Pt => ({ x: m.s * p.x + m.tx, y: m.s * p.y + m.ty });
export const invert = (m: Motion, p: Pt): Pt => ({ x: (p.x - m.tx) / m.s, y: (p.y - m.ty) / m.s });

/** Where a point marked in frame `from` sits in every frame from lo..hi, following the camera. */
export function carry(motions: Motion[], from: number, p: Pt, lo: number, hi: number): Map<number, Pt> {
  const out = new Map<number, Pt>();
  out.set(from, p);
  let q = p;
  for (let i = from + 1; i <= hi; i++) { q = apply(need(motions[i], "motions[i]"), q); out.set(i, q); }
  q = p;
  for (let i = from - 1; i >= lo; i--) { q = invert(need(motions[i + 1], "motions[i + 1]"), q); out.set(i, q); }
  return out;
}

// ---- what moved: the horse ----------------------------------------------------------------------------
export type Blob = { n: number; cx: number; cy: number; top: number; bot: number; pts: Int32Array }; // pts = pixel indexes; top/bot = rows

/**
 * Pixels that changed once the camera motion is taken out (frame i against frame i-1 moved by the camera),
 * then the biggest joined-up group of them = horse and rider. Groups touching the frame edge are allowed.
 */
export function movingBlob(prev: Uint8Array, cur: Uint8Array, w: number, h: number, m: Motion, minPx = 40, hint?: Pt | null): Blob | null {
  const diff = new Uint8Array(w * h);
  const hist = new Uint32Array(256);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const p = invert(m, { x, y });
      const px = Math.round(p.x), py = Math.round(p.y);
      if (px < 1 || py < 1 || px >= w - 1 || py >= h - 1) continue;
      // smallest difference against the 3x3 around the matched spot: forgives half-pixel camera errors on edges
      const c = cur[y * w + x] ?? 0;
      let best = 255;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const d = Math.abs(c - (prev[(py + dy) * w + px + dx] ?? 0));
        if (d < best) best = d;
      }
      diff[y * w + x] = best;
      hist[best] = (hist[best] ?? 0) + 1;
    }
  }
  // threshold: well above the noise floor of this pair of frames
  let total = 0; for (let i = 0; i < 256; i++) total += (hist[i] ?? 0);
  let acc = 0, p90 = 0;
  for (let i = 0; i < 256; i++) { acc += (hist[i] ?? 0); if (acc >= total * 0.9) { p90 = i; break; } }
  const thr = Math.max(14, p90 * 2);
  // ignore a thin band at the frame edges: new scenery slides in there as the camera pans
  const edge = Math.max(4, Math.round(w / 64));
  const mask = new Uint8Array(w * h);
  for (let y = edge; y < h - edge; y++) for (let x = edge; x < w - edge; x++) { const i = y * w + x; if ((diff[i] ?? 0) >= thr) mask[i] = 1; }
  // close small gaps (one dilation) so the horse's outline joins up
  const grown = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x;
    if (mask[i] || mask[i - 1] || mask[i + 1] || mask[i - w] || mask[i + w]) grown[i] = 1;
  }
  // joined-up groups; the horse is the biggest one that is shaped like an animal (not a long thin fence rail)
  const label = new Int32Array(w * h);
  const stack = new Int32Array(w * h);
  let bestScore = 0, bestLabel = 0, next = 0;
  const comps: { label: number; n: number; x0: number; x1: number; y0: number; y1: number }[] = [];
  for (let i = 0; i < w * h; i++) {
    if (!grown[i] || label[i]) continue;
    next++;
    let sp = 0, n = 0, x0 = w, x1 = 0, y0 = h, y1 = 0, gx = 0, gy = 0;
    stack[sp++] = i; label[i] = next;
    while (sp) {
      const j = stack[--sp] ?? 0; n++;
      const x = j % w, y = (j / w) | 0;
      gx += x; gy += y;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      const nb = [x > 0 ? j - 1 : -1, x < w - 1 ? j + 1 : -1, j - w, j + w];
      for (const k of nb) if (k >= 0 && k < w * h && grown[k] && !label[k]) { label[k] = next; stack[sp++] = k; }
    }
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    comps.push({ label: next, n, x0, x1, y0, y1 });
    if (n < minPx || bh < 6 || bw < 4 || bw > 6 * bh || bh > 6 * bw) continue;
    const fill = n / (bw * bh); // a rail or a pan edge is sparse and stretched; a horse is a solid shape
    // the horse doesn't jump across the picture between two frames: favour the group near where it just was
    const near = hint ? Math.exp(-Math.hypot(gx / n - hint.x, gy / n - hint.y) / (0.2 * w)) : 1;
    const score = n * Math.min(1, fill * 3) * near;
    if (score > bestScore) { bestScore = score; bestLabel = next; }
  }
  if (!bestLabel) return null;
  // A plain-coloured horse shows up as separate pieces (front edge, back edge, legs, rider): add the pieces that
  // sit right next to the chosen one, so its front edge (the nose) is always part of "the horse".
  const keep = new Set<number>([bestLabel]);
  const main = comps.find((c) => c.label === bestLabel)!;
  const gap = Math.max(6, Math.round(w * 0.06));
  let bx0 = main.x0, bx1 = main.x1, by0 = main.y0, by1 = main.y1;
  for (let grew = true; grew;) {
    grew = false;
    for (const c of comps) {
      if (keep.has(c.label) || c.n < 6) continue;
      if (c.x0 > bx1 + gap || c.x1 < bx0 - gap || c.y0 > by1 + gap || c.y1 < by0 - gap) continue;
      if ((Math.max(bx1, c.x1) - Math.min(bx0, c.x0)) > (bx1 - bx0 + 1) * 2.5 + gap) continue; // don't swallow the scenery
      keep.add(c.label); grew = true;
      bx0 = Math.min(bx0, c.x0); bx1 = Math.max(bx1, c.x1); by0 = Math.min(by0, c.y0); by1 = Math.max(by1, c.y1);
    }
  }
  // keep only the original (not grown) pixels of those pieces
  const pts: number[] = [];
  let sx = 0, sy = 0;
  for (let i = 0; i < w * h; i++) if (mask[i] && keep.has((label[i] ?? 0))) { pts.push(i); sx += i % w; sy += (i / w) | 0; }
  if (pts.length < minPx / 2) return null;
  let top = h, bot = 0;
  for (const i of pts) { const y = (i / w) | 0; if (y < top) top = y; if (y > bot) bot = y; }
  return { n: pts.length, cx: sx / pts.length, cy: sy / pts.length, top, bot, pts: Int32Array.from(pts) };
}

/** Signed distance of point p from the line a->b (pixels); positive on the left of a->b. */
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
