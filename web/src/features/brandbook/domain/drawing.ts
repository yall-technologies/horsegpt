import { PAD } from "../config/limits.ts";
import type { Point } from "./types.ts";

const inBox = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n <= PAD.size;
/** A drawing sent by a form: lines of whole-number points inside the box. Anything else is left out, and an empty one is null. */
export function readDrawing(raw: string): Point[][] | null {
  let got: unknown;
  try { got = JSON.parse(raw || "null"); } catch { return null; }
  if (!Array.isArray(got)) return null;
  let left: number = PAD.points;
  const out = got.slice(0, PAD.strokes).flatMap((line: unknown) => {
    if (!Array.isArray(line)) return [];
    const points = line.filter((p): p is Point => Array.isArray(p) && inBox(p[0]) && inBox(p[1])).slice(0, left).map(([x, y]): Point => [Math.round(x), Math.round(y)]);
    left -= points.length;
    return points.length ? [points] : [];
  });
  return out.length ? out : null;
}
/** One line as an SVG path. A single tap is a dot. */
export const pathOf = (line: Point[]) => line.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ") + (line.length === 1 ? " h0.01" : "");
