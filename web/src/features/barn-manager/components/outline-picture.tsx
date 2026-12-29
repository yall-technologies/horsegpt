import type { Point } from "../data/places";
import { outlinePath } from "../domain/walked";

const SIZE = 200;
const EDGE = 12;

/** The shape somebody walked, north up. */
export function OutlinePicture({ points, name }: { points: readonly Point[]; name: string }) {
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`Shape of ${name}`} className="h-48 w-48 rounded-[12px] border border-line bg-side">
      <path d={outlinePath(points, SIZE, EDGE)} className="fill-teal-soft stroke-teal" strokeWidth={2} strokeLinejoin="round" />
    </svg>
  );
}
