import { cx } from "@core/ui/cx";
import { flatAround, type XY } from "../../domain/local-xy";
import type { Units } from "../../domain/ride-core";
import { shortUnit } from "./words";

const WIDTH = 320;
const HEIGHT = 240;
const PAD = 22;
const MIN_SPAN_M = 5;
const MAX_DRAWN = 1500;
const BAR_SHARE = 0.4;
/** Scale bar lengths are 1, 2.5 or 5 times a power of ten. */
const BAR_PARTS = ["1", "2.5", "5"];
const BAR_STEPS = ["", "0", "00", "000", "0000"].flatMap((zeros) => BAR_PARTS.map((p) => Number(p) * Number(`1${zeros}`)));
const SPOT_R = 9;
const BAR_Y = 8;
const TEXT_DY = 4;
const INK = { teal: "#095751", ink: "#14201F", gold: "#63490D", grey: "#45504E" };

export type DrawnLine = { pts: readonly (readonly [number, number, ...number[]])[]; tone?: keyof typeof INK; dashed?: boolean; tag?: string };
export type Spot = { lng: number; lat: number; tag: string };

/** Lines and marked spots to scale, north up, with a scale bar. No map tiles. */
export function LineDrawing({ lines, spots = [], label, units, className }: { lines: DrawnLine[]; spots?: Spot[]; label: string; units: Units; className?: string }) {
  const all = [...lines.flatMap((l) => l.pts), ...spots.map((s) => [s.lng, s.lat] as const)];
  const first = all[0];
  if (!first) return <p className={cx("rounded-[12px] border border-dashed border-line bg-side p-4 text-center text-muted", className)}>Nothing to draw yet</p>;
  const to = flatAround(first);
  const xy = all.map(to);
  const xs = xy.map((p) => p.x), ys = xy.map((p) => p.y);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const scale = Math.min((WIDTH - PAD * 2) / Math.max(maxX - minX, MIN_SPAN_M), (HEIGHT - PAD * 2) / Math.max(maxY - minY, MIN_SPAN_M));
  const at = (p: XY) => ({ x: WIDTH / 2 + (p.x - (minX + maxX) / 2) * scale, y: HEIGHT / 2 - (p.y - (minY + maxY) / 2) * scale });
  const unit = shortUnit(units);
  const bar = [...BAR_STEPS].reverse().find((n) => (n / unit.per) * scale <= WIDTH * BAR_SHARE) ?? BAR_STEPS[0]!;
  const barPx = (bar / unit.per) * scale;
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={label} className={cx("w-full max-w-[560px] rounded-[12px] border border-line bg-side", className)}>
      {lines.map((l, n) => {
        const step = Math.max(1, Math.floor(l.pts.length / MAX_DRAWN));
        const part = l.pts.filter((_, i) => i % step === 0 || i === l.pts.length - 1).map((p) => at(to(p)));
        const mid = part[Math.floor(part.length / 2)];
        return (
          <g key={n}>
            <polyline points={part.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")} fill="none" stroke={INK[l.tone ?? "teal"]} strokeWidth={3}
              strokeDasharray={l.dashed ? "6 6" : undefined} strokeLinejoin="round" strokeLinecap="round" />
            {l.tag && mid && <text x={mid.x} y={mid.y - TEXT_DY} textAnchor="middle" fontSize={15} fontWeight={700} fill={INK.ink} stroke="#FFFFFF" strokeWidth={3} paintOrder="stroke">{l.tag}</text>}
          </g>
        );
      })}
      {spots.map((s, n) => {
        const p = at(to([s.lng, s.lat]));
        return (
          <g key={n}>
            <circle cx={p.x} cy={p.y} r={SPOT_R} fill="#FFFFFF" stroke={INK.ink} strokeWidth={2} />
            <text x={p.x} y={p.y + TEXT_DY} textAnchor="middle" fontSize={12} fontWeight={700} fill={INK.ink}>{s.tag}</text>
          </g>
        );
      })}
      <line x1={PAD} x2={PAD + barPx} y1={HEIGHT - BAR_Y} y2={HEIGHT - BAR_Y} stroke={INK.ink} strokeWidth={3} />
      <text x={PAD + barPx + TEXT_DY} y={HEIGHT - TEXT_DY} fontSize={12} fill={INK.ink}>{bar} {unit.word}</text>
    </svg>
  );
}
