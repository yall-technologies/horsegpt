import { need } from "../../../core/data/need.ts";

const BYTES_PER_PIXEL = 4;
/** Gray from color, as whole numbers that add up to 256 (8 bits), rounded to the nearest. */
const RED = 77, GREEN = 150, BLUE = 29, ROUND_UP = 128, WEIGHT_BITS = 8;
/** Fitting the camera's move: how often bad matches are thrown out, and the fewest that must stay. */
const PASSES = 4, MATCHES_LEAST = 6, NEAR_ZERO = 1e-6;
const ZOOM_OUT_MOST = 0.8, ZOOM_IN_MOST = 1.25, MISS_LEAST_PX = 1.5, MISS_TIMES = 2.5;
/** A zoom counts only when it is this big and fits this much better than a plain move. */
const ZOOM_SEEN = 0.002, ZOOM_MUST_BEAT = 0.7, TEXTURE_LEAST = 4;

export type Pt = { x: number; y: number }; // pixels in the analysis frame
export type Frame = { t: number; g: Uint8Array }; // t = seconds on the video's own clock; g = grey pixels, row by row
export type Motion = { s: number; tx: number; ty: number; ok: boolean }; // p_cur = s * p_prev + (tx, ty)
export const IDENTITY: Motion = { s: 1, tx: 0, ty: 0, ok: true };

// ---- small image helpers ------------------------------------------------------------------------------
/** RGBA picture (w*k by h*k) -> grey w by h, each output pixel the average of its k x k block. */
export function greyArea(px: Uint8ClampedArray, w: number, h: number, k: number): Uint8Array {
  const W = w * k, n = k * k, g = new Uint8Array(w * h);
  const row = new Uint32Array(w);
  for (let y = 0; y < h; y++) {
    row.fill(0);
    for (let dy = 0; dy < k; dy++) {
      let j = ((y * k + dy) * W) * BYTES_PER_PIXEL;
      for (let x = 0; x < w; x++) {
        let s = 0;
        for (let dx = 0; dx < k; dx++, j += BYTES_PER_PIXEL) s += (px[j] ?? 0) * RED + (px[j + 1] ?? 0) * GREEN + (px[j + 2] ?? 0) * BLUE;
        row[x] = (row[x] ?? 0) + s;
      }
    }
    for (let x = 0; x < w; x++) g[y * w + x] = ((row[x] ?? 0) / n + ROUND_UP) >> WEIGHT_BITS;
  }
  return g;
}

export function half(g: Uint8Array, w: number, h: number): { g: Uint8Array; w: number; h: number } {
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

export function blockSad(a: Uint8Array, b: Uint8Array, w: number, x0: number, y0: number, bs: number, dx: number, dy: number): number {
  let s = 0;
  for (let y = 0; y < bs; y++) {
    const ra = (y0 + y) * w + x0, rb = (y0 + y + dy) * w + x0 + dx;
    for (let x = 0; x < bs; x++) { const d = (a[ra + x] ?? 0) - (b[rb + x] ?? 0); s += d < 0 ? -d : d; }
  }
  return s;
}

export function blockTexture(a: Uint8Array, w: number, x0: number, y0: number, bs: number): number {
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
export function fitSimilarity(src: Pt[], dst: Pt[]): Motion {
  let keep = src.map((_, i) => i);
  let m: Motion = { s: 1, tx: 0, ty: 0, ok: false };
  for (let pass = 0; pass < PASSES; pass++) {
    if (keep.length < MATCHES_LEAST) return { ...m, ok: false };
    let mx = 0, my = 0, nx = 0, ny = 0;
    for (const i of keep) { mx += need(src[i], "src[i]").x; my += need(src[i], "src[i]").y; nx += need(dst[i], "dst[i]").x; ny += need(dst[i], "dst[i]").y; }
    const n = keep.length; mx /= n; my /= n; nx /= n; ny /= n;
    let num = 0, den = 0;
    for (const i of keep) {
      const ax = need(src[i], "src[i]").x - mx, ay = need(src[i], "src[i]").y - my;
      num += ax * (need(dst[i], "dst[i]").x - nx) + ay * (need(dst[i], "dst[i]").y - ny);
      den += ax * ax + ay * ay;
    }
    let s = den > NEAR_ZERO ? num / den : 1;
    if (!Number.isFinite(s) || s < ZOOM_OUT_MOST || s > ZOOM_IN_MOST) s = 1; // a zoom this fast between two frames is a bad fit
    m = { s, tx: nx - s * mx, ty: ny - s * my, ok: true };
    const res = keep.map((i) => Math.hypot(s * need(src[i], "src[i]").x + m.tx - need(dst[i], "dst[i]").x, s * need(src[i], "src[i]").y + m.ty - need(dst[i], "dst[i]").y));
    const sorted = [...res].sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length / 2)] ?? 0;
    const cut = Math.max(MISS_LEAST_PX, MISS_TIMES * med);
    const next = keep.filter((_, k) => (res[k] ?? 0) <= cut);
    if (next.length === keep.length) break;
    keep = next;
  }
  return m;
}

/** Shift only (median of the patch moves), unless shift + zoom explains the patches clearly better. */
export function bestFit(src: Pt[], dst: Pt[]): Motion {
  if (src.length < MATCHES_LEAST) return { s: 1, tx: 0, ty: 0, ok: false };
  const dx = src.map((p, i) => need(dst[i], "dst[i]").x - p.x), dy = src.map((p, i) => need(dst[i], "dst[i]").y - p.y);
  const med = (v: number[]) => { const q = [...v].sort((a, b) => a - b); return q[q.length >> 1] ?? 0; };
  const shift: Motion = { s: 1, tx: med(dx), ty: med(dy), ok: true };
  const err = (m: Motion) => med(src.map((p, i) => Math.hypot(m.s * p.x + m.tx - need(dst[i], "dst[i]").x, m.s * p.y + m.ty - need(dst[i], "dst[i]").y)));
  const zoom = fitSimilarity(src, dst);
  return zoom.ok && Math.abs(zoom.s - 1) > ZOOM_SEEN && err(zoom) < ZOOM_MUST_BEAT * err(shift) ? zoom : shift;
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
      if (blockTexture(P.g, P.w, x0, y0, bs) < TEXTURE_LEAST) continue; // flat dirt or sky: nothing to lock onto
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

