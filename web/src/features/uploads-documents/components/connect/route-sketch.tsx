import { DEGREES_PER_HALF_TURN } from "@core/config/units";

const MIN_SPAN = 1e-6;
/** Drawing box for the route, inside the 100-unit view with a margin. */
const DRAW_SIZE = 92;
// A small drawing of a ride's route (no map tiles, so nothing is sent to a map company).
export function RouteSketch({ coords, label, className }: { coords: [number, number][]; label: string; className?: string }) {
  if (coords.length < 2) return null;
  const lngs = coords.map((c) => c[0]), lats = coords.map((c) => c[1]);
  const minX = Math.min(...lngs), maxX = Math.max(...lngs), minY = Math.min(...lats), maxY = Math.max(...lats);
  const midLat = ((minY + maxY) / 2) * (Math.PI / DEGREES_PER_HALF_TURN);
  const w = Math.max((maxX - minX) * Math.cos(midLat), MIN_SPAN), h = Math.max(maxY - minY, MIN_SPAN);
  const s = DRAW_SIZE / Math.max(w, h);
  const ox = (100 - w * s) / 2, oy = (100 - h * s) / 2;
  const pts = coords.map(([x, y]) => `${(ox + (x - minX) * Math.cos(midLat) * s).toFixed(2)},${(oy + (maxY - y) * s).toFixed(2)}`);
  const [sx, sy] = (pts[0] ?? "0,0").split(","), [ex, ey] = (pts.at(-1) ?? "0,0").split(",");
  return (
    <svg viewBox="0 0 100 100" role="img" aria-label={label} className={className ?? "h-28 w-28 shrink-0 rounded-[12px] border border-line bg-side"}>
      <polyline points={pts.join(" ")} fill="none" stroke="var(--color-teal)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      <circle cx={sx} cy={sy} r="3" fill="var(--color-ok)" />
      <circle cx={ex} cy={ey} r="3" fill="var(--color-error)" />
    </svg>
  );
}
