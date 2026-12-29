import type { Box } from "./shape";
import type { Grey } from "./printed-text";

// Test copy only, never merged. Pure: which of the printed choices has a mark in its box, by counting dark dots. No AI.
export type Choice = { value: string; word: Box };
type Zone = { x0: number; x1: number; y0: number; y1: number };

/** The box drawn in a zone beside a word: its edges, and how much of its inside is dark. Null when there is no box. */
function boxIn(g: Grey, z: Zone, size: number): { ink: number; box: Box } | null {
  const ink = (x: number, y: number) => (g.data[y * g.width + x] ?? 255) < 150, line = new Set<number>();
  // A form's writing line runs on past the box; it is no part of it.
  for (let y = z.y0; y < z.y1; y++) for (let x = z.x0, run = 0; x < z.x1; x++) { run = ink(x, y) ? run + 1 : 0; if (run >= size * 2.2) line.add(y); }
  const dark = (x: number, y: number) => !line.has(y) && ink(x, y), seen = new Set<number>();
  // A box has four straight sides; a letter doesn't.
  const drawn = (x: number, y: number, w: number, h: number) => {
    const m = Math.max(1, Math.round(Math.min(w, h) * 0.14)), side = (n: number, at: (i: number, j: number) => boolean) => { let on = 0; for (let i = 0; i < n; i++) { for (let j = 0; j <= m; j++) if (at(i, j)) { on++; break; } } return on / n; };
    const sides = [side(w, (i, j) => dark(x + i, y + j)), side(w, (i, j) => dark(x + i, y + h - 1 - j)), side(h, (i, j) => dark(x + j, y + i)), side(h, (i, j) => dark(x + w - 1 - j, y + i))].sort((p, q) => p - q);
    return sides[0]! >= 0.8;
  };
  let best: { w: number; h: number; x: number; y: number } | null = null;
  for (let y = z.y0; y < z.y1; y++) for (let x = z.x0; x < z.x1; x++) {
    if (!dark(x, y) || seen.has(y * g.width + x)) continue;
    let a = x, b = x, c = y, d = y;
    const todo = [[x, y]]; seen.add(y * g.width + x);
    while (todo.length) {
      const [p = 0, q = 0] = todo.pop() ?? [];
      a = Math.min(a, p); b = Math.max(b, p); c = Math.min(c, q); d = Math.max(d, q);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const u = p + i, v = q + j, k = v * g.width + u; if (u >= z.x0 && u < z.x1 && v >= z.y0 && v < z.y1 && !seen.has(k) && dark(u, v)) { seen.add(k); todo.push([u, v]); } }
    }
    const w = b - a + 1, h = d - c + 1;
    if (w >= size * 0.45 && h >= size * 0.45 && w <= size * 2 && h <= size * 2 && Math.max(w, h) / Math.min(w, h) < 1.5 && drawn(a, c, w, h) && (!best || w * h > best.w * best.h)) best = { w, h, x: a, y: c };
  }
  if (!best) return null;
  let on = 0, all = 0; const m = 0.24;
  for (let y = Math.round(best.y + best.h * m); y < best.y + best.h * (1 - m); y++) for (let x = Math.round(best.x + best.w * m); x < best.x + best.w * (1 - m); x++) { all++; if (dark(x, y)) on++; }
  return all ? { ink: on / all, box: { x0: best.x, y0: best.y, x1: best.x + best.w, y1: best.y + best.h } } : null;
}

/** The one choice whose box is marked while every other box is empty. Null when that isn't plain. */
export function ticked(g: Grey, found: Choice[]): { value: string; boxes: { value: string; box: Box }[] } | null {
  const first = new Map<string, Choice>(); for (const c of found) if (!first.has(c.value)) first.set(c.value, c); else return null;
  const list = [...first.values()], side = (left: boolean) => list.map((c) => {
    const h = c.word.y1 - c.word.y0, others = list.filter((o) => o !== c && o.word.y0 < c.word.y1 && o.word.y1 > c.word.y0);
    const wall = left ? Math.max(0, ...others.filter((o) => o.word.x1 <= c.word.x0).map((o) => o.word.x1 + 1)) : Math.min(g.width, ...others.filter((o) => o.word.x0 >= c.word.x1).map((o) => o.word.x0 - 1));
    const x0 = left ? Math.max(wall, c.word.x0 - h * 3) : c.word.x1 + 2, x1 = left ? c.word.x0 - 2 : Math.min(wall, c.word.x1 + h * 3);
    return boxIn(g, { x0: Math.round(x0), x1: Math.round(x1), y0: Math.max(0, Math.round(c.word.y0 - h * 0.5)), y1: Math.min(g.height, Math.round(c.word.y1 + h * 0.5)) }, h);
  });
  // In a row, the box between two words belongs to one of them: the side where every choice has its own box.
  const [l, r] = [side(true), side(false)].map((s) => (s.every((x) => x !== null) ? s : null));
  if (Boolean(l) === Boolean(r)) return null;
  const all = (l ?? r)!.map((x, i) => ({ ink: x!.ink, box: x!.box, value: list[i]!.value })), on = all.filter((x) => x.ink >= 0.12), off = all.filter((x) => x.ink <= 0.04);
  return on.length === 1 && off.length === all.length - 1 ? { value: on[0]!.value, boxes: all } : null;
}
