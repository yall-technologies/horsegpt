// One measure by week as thin bars (one hue, one axis). Each bar has a hover title, and the same numbers
// are in a table under the charts, so nothing depends on seeing the bars.
export function BarChart({ title, rows, fmt }: { title: string; rows: { label: string; value: number }[]; fmt: (v: number) => string }) {
  const w = 360, h = 150, top = 18, bottom = 22, left = 4;
  const max = Math.max(...rows.map((r) => r.value), 0);
  const slot = (w - left) / Math.max(rows.length, 1);
  const bw = Math.max(4, Math.min(22, slot - 4));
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
              {bh > 0 && <path d={`M${x},${h - bottom} V${y + 4} Q${x},${y} ${x + 4},${y} H${x + bw - 4} Q${x + bw},${y} ${x + bw},${y + 4} V${h - bottom} Z`} fill="#095751" />}
              {i === best && r.value > 0 && <text x={x + bw / 2} y={y - 5} textAnchor="middle" fontSize={11} fill="#14201F">{fmt(r.value)}</text>}
              {(i === 0 || i === rows.length - 1 || i % 4 === 0) && <text x={x + bw / 2} y={h - 6} textAnchor="middle" fontSize={10} fill="#45504E">{r.label}</text>}
            </g>
          );
        })}
      </svg>
    </figure>
  );
}
