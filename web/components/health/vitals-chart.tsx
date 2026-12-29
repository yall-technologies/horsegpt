import { chartGeometry, vitalSpec, VITALS, type AgeGroup, type Point, type VitalKey, type VitalRanges } from "@/lib/vitals";
import { longDate } from "@/lib/care-dates";

import { need } from "@core/data/need";
// One reading over time, drawn as simple SVG (no chart library). The shaded band is the usual range for the horse's age,
// with the words "Usual range" on it, so it never relies on color alone. A dashed band is this horse's own usual range
// (shown once there are 5 readings). The numbers are also in a list under the drawing for screen readers.
// The drawing is 340 wide so text stays 16 px on a phone.
export function VitalsChart({ points, vkey, title, className, age = "adult", own, ranges }: {
  points: Point[]; vkey: VitalKey; title: string; className?: string; age?: AgeGroup; own?: { lo: number; hi: number } | null; ranges?: VitalRanges;
}) {
  const s = vitalSpec(vkey, age, ranges);
  const g = chartGeometry(points, vkey, 340, 240, age, ranges);
  const path = g.points.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const first = need(points[0], "points[0]"), last = need(points[points.length - 1], "points[points.length - 1]");
  const summary = `${title}: ${points.length} reading${points.length === 1 ? "" : "s"}, latest ${last.value} ${s.unit} on ${longDate(last.date)}${
    s.low != null ? `. Usual range ${s.low} to ${s.high}` : ""}${own ? `. This horse's own usual ${own.lo.toFixed(1)} to ${own.hi.toFixed(1)}` : ""}.`;
  const yOf = (v: number) => g.pad.t + (1 - (v - g.yMin) / (g.yMax - g.yMin)) * (g.height - g.pad.t - g.pad.b);
  const ownTop = own ? Math.max(g.pad.t, yOf(own.hi)) : 0, ownBottom = own ? Math.min(g.height - g.pad.b, yOf(own.lo)) : 0;
  return (
    <figure className={className}>
      <svg viewBox={`0 0 ${g.width} ${g.height}`} role="img" aria-label={summary} className="h-auto w-full max-w-[560px]">
        <title>{summary}</title>
        {g.band && (
          <g>
            <rect x={g.pad.l} y={g.band.y1} width={g.width - g.pad.l - g.pad.r} height={Math.max(2, g.band.y2 - g.band.y1)} fill="#E6F2E8" stroke="#B9D8BF" />
            <text x={g.width - g.pad.r - 4} y={g.band.y1 + 16} textAnchor="end" fontSize="16" fill="#1E6B34" fontWeight="600">Usual range</text>
          </g>
        )}
        {own && ownBottom > ownTop && <rect x={g.pad.l} y={ownTop} width={g.width - g.pad.l - g.pad.r} height={ownBottom - ownTop} fill="none" stroke="#6A4C93" strokeWidth="2" strokeDasharray="6 4" />}
        {g.yTicks.map((t, i) => (
          <g key={i}>
            <line x1={g.pad.l} x2={g.width - g.pad.r} y1={t.y} y2={t.y} stroke="#E8E1D4" strokeDasharray="3 4" />
            <text x={g.pad.l - 6} y={t.y + 5} textAnchor="end" fontSize="16" fill="#5C5446">{t.label}</text>
          </g>
        ))}
        <line x1={g.pad.l} x2={g.width - g.pad.r} y1={g.height - g.pad.b} y2={g.height - g.pad.b} stroke="#8A8272" />
        {points.length > 1 && <path d={path} fill="none" stroke="#095751" strokeWidth="3" strokeLinejoin="round" />}
        {g.points.map((p) => <circle key={p.p.id} cx={p.x} cy={p.y} r="6" fill="#fff" stroke="#095751" strokeWidth="3" />)}
        <text x={g.pad.l} y={g.height - 6} fontSize="16" fill="#5C5446">{shortDay(first.date)}</text>
        {points.length > 1 && <text x={g.width - g.pad.r} y={g.height - 6} textAnchor="end" fontSize="16" fill="#5C5446">{shortDay(last.date)}</text>}
      </svg>
      {own && <p className="text-[14.5px] text-muted">Dashed box: this horse&apos;s own usual range ({own.lo.toFixed(VITALS[vkey].decimals)} to {own.hi.toFixed(VITALS[vkey].decimals)}).</p>}
      <figcaption className="sr-only">{summary}</figcaption>
      <ul className="sr-only">{points.map((p) => <li key={p.id}>{longDate(p.date)}: {p.value} {s.unit}</li>)}</ul>
    </figure>
  );
}
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const shortDay = (ymd: string) => `${MON[Number(ymd.slice(5, 7)) - 1]} ${Number(ymd.slice(8, 10))}`;
