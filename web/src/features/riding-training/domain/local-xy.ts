import { DEGREES_PER_HALF_TURN } from "../../../core/config/units.ts";

/** Metres per degree of latitude: close enough over an arena or a day's ride. */
const M_PER_DEGREE = 111_320;

export type LngLat = readonly [number, number, ...number[]];
export type XY = { x: number; y: number };

/** A flat map around one spot, in metres: x east, y north. */
export function flatAround(origin: LngLat) {
  const kx = M_PER_DEGREE * Math.cos((origin[1] * Math.PI) / DEGREES_PER_HALF_TURN);
  return (p: LngLat): XY => ({ x: (p[0] - origin[0]) * kx, y: (p[1] - origin[1]) * M_PER_DEGREE });
}
export const xyDist = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y);

/** Metres from a point to the stretch between two others. */
export function segmentDist(p: XY, a: XY, b: XY): number {
  const dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

/** Metres from a spot to the nearest part of a line. Infinity when there is no line. */
export function distanceToLine(spot: LngLat, line: readonly LngLat[]): number {
  const to = flatAround(spot), origin = { x: 0, y: 0 };
  let best = Infinity;
  for (let i = 0; i < line.length; i++) best = Math.min(best, segmentDist(origin, to(line[Math.max(0, i - 1)]!), to(line[i]!)));
  return best;
}
