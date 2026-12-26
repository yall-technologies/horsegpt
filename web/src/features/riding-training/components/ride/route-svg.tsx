import { cx } from "@core/ui/cx";
import { DEGREES_PER_HALF_TURN } from "@core/config/units";

const SMALL_HEIGHT = 160;
const FULL_HEIGHT = 220;
const MIN_SPAN = 1e-6;
const MAX_DRAWN = 1500;

// A simple drawing of a GPS route: no map tiles, no key. North is up; start is a green ring, finish a dark dot.
export function RouteSvg({ coords, label, className, small, dot }: { coords: [number, number, ...number[]][]; label: string; className?: string; small?: boolean; dot?: [number, number] }) {
  const w = 320, h = small ? SMALL_HEIGHT : FULL_HEIGHT, pad = 14;
  if (coords.length < 2) {
    return (
      <div role="img" aria-label={`${label}. Not enough GPS points to draw a route.`}
        className={cx("grid place-items-center rounded-[12px] border border-dashed border-line bg-side text-[15px] text-muted", small ? "h-28" : "h-40", className)}>
        No route to draw yet
      </div>
    );
  }
  const lat0 = coords.reduce((s, p) => s + p[1], 0) / coords.length;
  const k = Math.cos((lat0 * Math.PI) / DEGREES_PER_HALF_TURN);
  const xs = coords.map((p) => p[0] * k), ys = coords.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const span = Math.max(maxX - minX, maxY - minY, MIN_SPAN);
  const sx = (w - pad * 2) / span, sy = (h - pad * 2) / span;
  const s = Math.min(sx, sy);
  const ox = (w - (maxX - minX) * s) / 2, oy = (h - (maxY - minY) * s) / 2;
  const at = (x: number, y: number) => [ox + (x - minX) * s, h - (oy + (y - minY) * s)] as const;
  const P = (i: number) => at(xs[i] ?? 0, ys[i] ?? 0);
  const now = dot ? at(dot[0] * k, dot[1]) : null;
  const step = Math.max(1, Math.floor(coords.length / MAX_DRAWN));
  let d = "";
  for (let i = 0; i < coords.length; i += step) { const [x, y] = P(i); d += `${d ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`; }
  const [ex, ey] = P(coords.length - 1); d += `L${ex.toFixed(1)},${ey.toFixed(1)}`;
  const [sx0, sy0] = P(0);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} className={cx("w-full rounded-[12px] border border-line bg-side", className)}>
      <path d={d} fill="none" stroke="#095751" strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={sx0} cy={sy0} r={6} fill="#FFFFFF" stroke="#1E6B34" strokeWidth={3} />
      <circle cx={ex} cy={ey} r={6} fill="#14201F" />
      {now && <circle cx={now[0]} cy={now[1]} r={8} fill="#B7791F" stroke="#FFFFFF" strokeWidth={2} />}
    </svg>
  );
}
