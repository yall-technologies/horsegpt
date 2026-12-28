import type { PatternSize, TurnNumbers } from "./run-types.ts";
// Where things sit on the drawing of a pattern. Pure geometry, unit-tested. The pattern is in feet from the middle of the
// timer line (across, up); the drawing is measured from its top left corner, so "up" is turned over.

export const MAP_WIDTH = 320;
const MARGIN = 34;
const MAX_HEIGHT = 420;
const TURN_RADIUS = 7;
const LINE_HALF_FEET = 15;
/** A difference smaller than this reads as the same time. */
export const EVEN_MS = 5;

export type Spot = { x: number; y: number };
export type MapTurn = Spot & { n: number; r: number; pocketR: number | null };
export type MapLeg = { from: Spot; to: Spot; mid: Spot };
export type PatternDrawing = { width: number; height: number; line: { x1: number; x2: number; y: number }; turns: MapTurn[]; legs: MapLeg[] };
export type LegTone = "lost" | "gained" | "even" | "none";

export const legTone = (lostMs: number | null): LegTone => (lostMs === null ? "none" : lostMs >= EVEN_MS ? "lost" : lostMs <= -EVEN_MS ? "gained" : "even");

/** The arena drawn to scale. Null when the pattern has no fixed turns. */
export function patternDrawing(size: PatternSize | null, measured: TurnNumbers[] = []): PatternDrawing | null {
  if (!size?.turns.length) return null;
  const xs = [-LINE_HALF_FEET, LINE_HALF_FEET, ...size.turns.map((t) => t[0])];
  const ys = [0, ...size.turns.map((t) => t[1])];
  const left = Math.min(...xs), right = Math.max(...xs), low = Math.min(...ys), high = Math.max(...ys);
  const scale = Math.min((MAP_WIDTH - 2 * MARGIN) / (right - left), (MAX_HEIGHT - 2 * MARGIN) / Math.max(1, high - low));
  const height = (high - low) * scale + 2 * MARGIN;
  const offset = (MAP_WIDTH - (right - left) * scale) / 2;
  const at = (x: number, y: number): Spot => ({ x: offset + (x - left) * scale, y: MARGIN + (high - y) * scale });
  const home = at(0, 0);
  const turns = size.turns.map(([x, y], i) => {
    const pocket = measured.find((m) => m.turn === i + 1)?.pocket_ft;
    return { ...at(x, y), n: i + 1, r: TURN_RADIUS, pocketR: pocket && pocket > 0 ? pocket * scale : null };
  });
  const stops: Spot[] = [home, ...turns, home];
  const legs = stops.slice(1).map((to, i) => {
    const from = stops[i] ?? home;
    return { from: { x: from.x, y: from.y }, to: { x: to.x, y: to.y }, mid: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 } };
  });
  return { width: MAP_WIDTH, height, line: { x1: at(-LINE_HALF_FEET, 0).x, x2: at(LINE_HALF_FEET, 0).x, y: home.y }, turns, legs };
}
