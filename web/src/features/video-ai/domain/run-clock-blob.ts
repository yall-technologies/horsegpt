import { type Motion, type Pt, half, invert } from "./run-clock-motion.ts";

const GRAYS = 256;
/** What counts as moving: above the change that this share of the picture stays under, and never below the least. */
const MOST = 0.9, CHANGE_LEAST = 14;
/** The border of the picture is left out: at least this many pixels, or this part of the width. */
const EDGE_LEAST_PX = 4, EDGE_PARTS = 64;
/** A horse is at least this tall and wide, and never this many times longer one way than the other. */
const SHORTEST_PX = 6, NARROWEST_PX = 4, LONGEST_SHAPE = 6;
const HINT_REACH = 0.2, FILL_WEIGHT = 3;
/** Pieces this close to the horse belong to it, unless they make it grow too much. */
const GAP_LEAST_PX = 6, GAP_PART = 0.06, PIECE_LEAST_PX = 6, GROW_MOST = 2.5;

// ---- what moved: the horse ----------------------------------------------------------------------------
export type Blob = { n: number; cx: number; cy: number; top: number; bot: number; pts: Int32Array }; // pts = pixel indexes; top/bot = rows

/**
 * Pixels that changed once the camera motion is taken out (frame i against frame i-1 moved by the camera),
 * then the biggest joined-up group of them = horse and rider. Groups touching the frame edge are allowed.
 */
export function movingBlob(prev: Uint8Array, cur: Uint8Array, w: number, h: number, m: Motion, minPx = 40, hint?: Pt | null): Blob | null {
  const diff = new Uint8Array(w * h);
  const hist = new Uint32Array(GRAYS);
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
  let total = 0; for (let i = 0; i < GRAYS; i++) total += (hist[i] ?? 0);
  let acc = 0, p90 = 0;
  for (let i = 0; i < GRAYS; i++) { acc += (hist[i] ?? 0); if (acc >= total * MOST) { p90 = i; break; } }
  const thr = Math.max(CHANGE_LEAST, p90 * 2);
  // ignore a thin band at the frame edges: new scenery slides in there as the camera pans
  const edge = Math.max(EDGE_LEAST_PX, Math.round(w / EDGE_PARTS));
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
    if (n < minPx || bh < SHORTEST_PX || bw < NARROWEST_PX || bw > LONGEST_SHAPE * bh || bh > LONGEST_SHAPE * bw) continue;
    const fill = n / (bw * bh); // a rail or a pan edge is sparse and stretched; a horse is a solid shape
    // the horse doesn't jump across the picture between two frames: favour the group near where it just was
    const near = hint ? Math.exp(-Math.hypot(gx / n - hint.x, gy / n - hint.y) / (HINT_REACH * w)) : 1;
    const score = n * Math.min(1, fill * FILL_WEIGHT) * near;
    if (score > bestScore) { bestScore = score; bestLabel = next; }
  }
  if (!bestLabel) return null;
  // A plain-coloured horse shows up as separate pieces (front edge, back edge, legs, rider): add the pieces that
  // sit right next to the chosen one, so its front edge (the nose) is always part of "the horse".
  const keep = new Set<number>([bestLabel]);
  const main = comps.find((c) => c.label === bestLabel)!;
  const gap = Math.max(GAP_LEAST_PX, Math.round(w * GAP_PART));
  let bx0 = main.x0, bx1 = main.x1, by0 = main.y0, by1 = main.y1;
  for (let grew = true; grew;) {
    grew = false;
    for (const c of comps) {
      if (keep.has(c.label) || c.n < PIECE_LEAST_PX) continue;
      if (c.x0 > bx1 + gap || c.x1 < bx0 - gap || c.y0 > by1 + gap || c.y1 < by0 - gap) continue;
      if ((Math.max(bx1, c.x1) - Math.min(bx0, c.x0)) > (bx1 - bx0 + 1) * GROW_MOST + gap) continue; // don't swallow the scenery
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
