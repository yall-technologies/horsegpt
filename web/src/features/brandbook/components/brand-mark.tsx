import { PAD } from "../config/limits";
import { pathOf } from "../domain/drawing";
import type { Point } from "../domain/types";

/** A drawn brand. Words beside it say how it reads, so the picture itself is quiet for screen readers. */
export function BrandMark({ drawing, className }: { drawing: Point[][]; className?: string }) {
  return (
    <svg viewBox={`0 0 ${PAD.size} ${PAD.size}`} aria-hidden="true" className={className}>
      {drawing.map((line, i) => <path key={i} d={pathOf(line)} fill="none" stroke="currentColor" strokeWidth={PAD.line} strokeLinecap="round" strokeLinejoin="round" />)}
    </svg>
  );
}
