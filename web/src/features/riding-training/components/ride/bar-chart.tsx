
const BAR_MIN = 4;
const BAR_MAX = 22;
const BAR_GAP = 4;
const CORNER = 4;
const VALUE_LIFT = 5;
const LABEL_EVERY = 4;
const LABEL_LIFT = 6;

// One measure by week as thin bars (one hue, one axis). Each bar has a hover title, and the same numbers
// are in a table under the charts, so nothing depends on seeing the bars.
export function BarChart({ title, rows, fmt }: { title: string; rows: { label: string; value: number }[]; fmt: (v: number) => string }) {
  const w = 360, h = 150, top = 18, bottom = 22, left = 4;
  const max = Math.max(...rows.map((r) => r.value), 0);
  const slot = (w - left) / Math.max(rows.length, 1);
  const bw = Math.max(BAR_MIN, Math.min(BAR_MAX, slot - BAR_GAP));
  const best = rows.reduce((bi, r, i) => (r.value > (rows[bi]?.value ?? -1) ? i : bi), 0);
  return (
    <figure className="grid gap-2">
      <figcaption className="font-semibold">{title}</figcaption>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${title}, by week. Highest: ${rows[best] ? `${fmt(rows[best].value)} in the week of ${rows[best].label}` : "none"}. All numbers are in the table below.`} className="w-full">
        <line x1={0} x2={w} y1={h - bottom} y2={h - bottom} stroke="#E5DDCC" strokeWidth={1} />
        {rows.map((r, i) => {
          const bh = max > 0 ? ((h - top - bottom) * r.value) / max : 0;
          const x = left + i * slot + (slot - bw) / 2;
          const y = h - bottom - bh;
          return (
            <g key={r.label}>
              <title>{`Week of ${r.label}: ${fmt(r.value)}`}</title>
              <rect x={left + i * slot} y={top} width={slot} height={h - top - bottom} fill="transparent" />
              {bh > 0 && <path d={`M${x},${h - bottom} V${y + CORNER} Q${x},${y} ${x + CORNER},${y} H${x + bw - CORNER} Q${x + bw},${y} ${x + bw},${y + CORNER} V${h - bottom} Z`} fill="#095751" />}
              {i === best && r.value > 0 && <text x={x + bw / 2} y={y - VALUE_LIFT} textAnchor="middle" fontSize={11} fill="#14201F">{fmt(r.value)}</text>}
              {(i === 0 || i === rows.length - 1 || i % LABEL_EVERY === 0) && <text x={x + bw / 2} y={h - LABEL_LIFT} textAnchor="middle" fontSize={10} fill="#45504E">{r.label}</text>}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
