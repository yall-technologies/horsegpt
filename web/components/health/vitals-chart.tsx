import { chartGeometry, VITALS, type Point, type VitalKey } from "@/lib/vitals";
import { longDate } from "@/lib/care-dates";

// One reading over time, drawn as simple SVG (no chart library). The shaded band is the usual range for a resting
// adult horse, with the words "Usual range" on it, so it never relies on color alone. The numbers are also in a list
// under the drawing for screen readers.
export function VitalsChart({ points, vkey, title, className }: { points: Point[]; vkey: VitalKey; title: string; className?: string }) {
  const s = VITALS[vkey];
  const g = chartGeometry(points, vkey, 640, 220);
  const path = g.points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const first = points[0], last = points[points.length - 1];
  const summary = `${title}: ${points.length} reading${points.length === 1 ? "" : "s"}, latest ${last.value} ${s.unit} on ${longDate(last.date)}${
    s.low != null ? `. Usual range ${s.low} to ${s.high}` : ""}.`;
  return (
    <figure className={className}>
      <svg viewBox={`0 0 ${g.width} ${g.height}`} role="img" aria-label={summary} className="h-auto w-full max-w-full">
        <title>{summary}</title>
        {g.band && (
          <g>
            <rect x={g.pad.l} y={g.band.y1} width={g.width - g.pad.l - g.pad.r} height={Math.max(2, g.band.y2 - g.band.y1)} fill="#E6F2E8" stroke="#B9D8BF" />
            <text x={g.width - g.pad.r - 4} y={g.band.y1 + 13} textAnchor="end" fontSize="12" fill="#1E6B34" fontWeight="600">Usual range</text>
          </g>
        )}
        {g.yTicks.map((t, i) => (
          <g key={i}>
            <line x1={g.pad.l} x2={g.width - g.pad.r} y1={t.y} y2={t.y} stroke="#E8E1D4" strokeDasharray="3 4" />
            <text x={g.pad.l - 6} y={t.y + 4} textAnchor="end" fontSize="12" fill="#5C5446">{t.label}</text>
          </g>
        ))}
        <line x1={g.pad.l} x2={g.width - g.pad.r} y1={g.height - g.pad.b} y2={g.height - g.pad.b} stroke="#8A8272" />
        {points.length > 1 && <path d={path} fill="none" stroke="#0B6E66" strokeWidth="2.5" strokeLinejoin="round" />}
        {g.points.map((p) => (
          <circle key={p.p.id} cx={p.x} cy={p.y} r="5" fill="#fff" stroke="#0B6E66" strokeWidth="2.5" />
        ))}
        <text x={g.pad.l} y={g.height - 8} fontSize="12" fill="#5C5446">{longDate(first.date)}</text>
        {points.length > 1 && <text x={g.width - g.pad.r} y={g.height - 8} textAnchor="end" fontSize="12" fill="#5C5446">{longDate(last.date)}</text>}
      </svg>
      <figcaption className="sr-only">{summary}</figcaption>
      <ul className="sr-only">
        {points.map((p) => <li key={p.id}>{longDate(p.date)}: {p.value} {s.unit}</li>)}
      </ul>
    </figure>
  );
}
