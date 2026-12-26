import type { Pt } from "./track-math.ts";

/** Fewer points for sending, with the breaks moved to match. The ends and the first point after each break are kept. */
export function packTrack(pts: readonly Pt[], breaks: readonly number[], most: number): { pts: Pt[]; breaks: number[] } {
  if (pts.length <= most) return { pts: [...pts], breaks: [...breaks] };
  const step = Math.ceil(pts.length / most);
  const cuts = new Set(breaks);
  const out: Pt[] = [], moved: number[] = [];
  pts.forEach((p, i) => {
    if (cuts.has(i)) moved.push(out.length);
    if (i % step === 0 || i === pts.length - 1 || cuts.has(i)) out.push(p);
  });
  return { pts: out, breaks: moved };
}
