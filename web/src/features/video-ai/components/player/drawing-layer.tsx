"use client";
import { degreesAt, type Stroke } from "../../domain/drawing";

/** The drawing space is this wide; its height follows the video's shape. */
export const DRAW_WIDTH = 1000;
/** Fixed gold, so it reads over a video in every theme. */
export const INK = "#F2C14E";
const LINE_WIDTH = 6;
const HEAD_LENGTH = 34, HEAD_SPREAD = 0.45, LABEL_SIZE = 40, LABEL_GAP = 16, LABEL_EDGE = 8;
const pen = { stroke: INK, strokeWidth: LINE_WIDTH, strokeLinecap: "round", strokeLinejoin: "round", fill: "none" } as const;

function Shape({ s, aspect, mirror }: { s: Stroke; aspect: number; mirror: boolean }) {
  const h = DRAW_WIDTH / aspect;
  const pts = s.pts.map(([x, y]) => [x * DRAW_WIDTH, y * h] as const);
  const a = pts[0], b = pts[pts.length - 1];
  if (!a || !b) return null;
  const line = <polyline points={pts.map((p) => p.join(",")).join(" ")} {...pen} />;
  if (s.t === "circle") return <circle cx={a[0]} cy={a[1]} r={Math.hypot(b[0] - a[0], b[1] - a[1])} {...pen} />;
  if (s.t === "arrow") {
    const way = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const head = [way - HEAD_SPREAD, way + HEAD_SPREAD].map((t) => `${b[0] - HEAD_LENGTH * Math.cos(t)},${b[1] - HEAD_LENGTH * Math.sin(t)}`);
    return <g {...pen}>{line}<polyline points={`${head[0]} ${b[0]},${b[1]} ${head[1]}`} /></g>;
  }
  const corner = pts[1], degrees = s.t === "angle" ? degreesAt(s.pts, aspect) : null;
  return (
    <g>
      {line}
      {corner && degrees !== null && (
        <text transform={`translate(${corner[0]} ${corner[1]}) scale(${mirror ? -1 : 1} 1)`} x={LABEL_GAP} y={-LABEL_GAP} fontSize={LABEL_SIZE} fontWeight={700}
          fill={INK} stroke="black" strokeWidth={LABEL_EDGE} paintOrder="stroke">{degrees}°</text>
      )}
    </g>
  );
}

/** What is drawn over the picture, plus an empty group the open panel draws its own marks into. */
export function DrawingLayer({ strokes, aspect, mirror, panelRef }: { strokes: Stroke[]; aspect: number; mirror: boolean; panelRef: (g: SVGGElement | null) => void }) {
  return (
    <svg viewBox={`0 0 ${DRAW_WIDTH} ${DRAW_WIDTH / aspect}`} preserveAspectRatio="none" role="img" aria-label={strokes.length ? `Drawing on the picture, ${strokes.length} ${strokes.length === 1 ? "mark" : "marks"}` : "Marks on the picture"}
      className="pointer-events-none absolute inset-0 h-full w-full">
      {strokes.map((s, i) => <Shape key={i} s={s} aspect={aspect} mirror={mirror} />)}
      <g ref={panelRef} />
    </svg>
  );
}
