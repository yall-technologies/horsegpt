import type { Point } from "../data/places.ts";

const FEET_PER_DEGREE = 364_567;
const SQUARE_FEET_PER_ACRE = 43_560;
const HALF_TURN = 180;
const TENTHS = 10;

type Flat = { x: number; y: number };
/** Points as feet on flat ground. Right to well under a foot across a ranch. */
export function flatten(points: readonly Point[]): Flat[] {
  const first = points[0];
  if (!first) return [];
  const squeeze = Math.cos((first.lat * Math.PI) / HALF_TURN);
  return points.map((p) => ({ x: (p.lng - first.lng) * FEET_PER_DEGREE * squeeze, y: (first.lat - p.lat) * FEET_PER_DEGREE }));
}
/** What a walked line measures: the acres inside it and the feet of fence around it. */
export function measure(points: readonly Point[]): { acres: number; fenceFeet: number } {
  const flat = flatten(points);
  let twice = 0, around = 0;
  flat.forEach((a, i) => {
    const b = flat[(i + 1) % flat.length] ?? a;
    twice += a.x * b.y - b.x * a.y;
    around += Math.hypot(b.x - a.x, b.y - a.y);
  });
  return { acres: Math.round((Math.abs(twice) / 2 / SQUARE_FEET_PER_ACRE) * TENTHS * TENTHS) / (TENTHS * TENTHS), fenceFeet: Math.round(around) };
}
/** The walked line as an SVG path in a box of the given size, north up. */
export function outlinePath(points: readonly Point[], size: number, edge: number): string {
  const flat = flatten(points);
  const xs = flat.map((p) => p.x), ys = flat.map((p) => p.y);
  const left = Math.min(...xs), top = Math.min(...ys);
  const scale = (size - edge * 2) / Math.max(Math.max(...xs) - left, Math.max(...ys) - top, 1);
  return `${flat.map((p, i) => `${i ? "L" : "M"}${(edge + (p.x - left) * scale).toFixed(1)} ${(edge + (p.y - top) * scale).toFixed(1)}`).join(" ")} Z`;
}
