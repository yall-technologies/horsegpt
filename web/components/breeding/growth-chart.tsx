import { typicalWeight } from "@/lib/breeding/dates";

// Foal weight against the typical growth line (percent of mature weight by age). The table under it says the same
// in words, so the chart is never the only way to read it.
export function GrowthChart({ points, matureLb = 1100 }: { points: { months: number; lb: number; on: string }[]; matureLb?: number }) {
  const maxM = Math.max(12, Math.ceil(Math.max(0, ...points.map((p) => p.months)) / 6) * 6 + 6);
  const maxLb = Math.max(typicalWeight(maxM, matureLb), ...points.map((p) => p.lb)) * 1.08;
  const W = 640, H = 260, L = 48, R = 12, T = 12, B = 36;
  const x = (m: number) => L + (m / maxM) * (W - L - R);
  const y = (lb: number) => T + (1 - lb / maxLb) * (H - T - B);
  const line = Array.from({ length: maxM * 2 + 1 }, (_, i) => i / 2).map((m, i) => `${i ? "L" : "M"}${x(m).toFixed(1)},${y(typicalWeight(m, matureLb)).toFixed(1)}`).join(" ");
  const ticksY = [0, 0.25, 0.5, 0.75, 1].map((f) => Math.round((maxLb * f) / 100) * 100);
  const ticksX = Array.from({ length: maxM / 6 + 1 }, (_, i) => i * 6);
  return (
    <figure className="grid gap-2">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Foal weight against the typical line for a ${matureLb} lb adult. ${points.length} weighing${points.length === 1 ? "" : "s"}.`} className="w-full max-w-[720px]">
        {ticksY.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#E5DDCC" strokeWidth="1" />
            <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="12" fill="#45504E">{t}</text>
          </g>
        ))}
        {ticksX.map((m, i) => <text key={m} x={x(m)} y={H - 12} textAnchor={i === ticksX.length - 1 ? "end" : i === 0 ? "start" : "middle"} fontSize="12" fill="#45504E">{m} mo</text>)}
        <path d={line} fill="none" stroke="#095751" strokeWidth="2" strokeDasharray="6 5" />
        {points.length > 1 && <path d={points.map((p, i) => `${i ? "L" : "M"}${x(p.months).toFixed(1)},${y(p.lb).toFixed(1)}`).join(" ")} fill="none" stroke="#7A5A10" strokeWidth="2.5" />}
        {points.map((p) => <circle key={p.on} cx={x(p.months)} cy={y(p.lb)} r="5" fill="#F2C14E" stroke="#7A5A10" strokeWidth="2" />)}
      </svg>
      <figcaption className="flex flex-wrap gap-4 text-[14px] text-muted">
        <span className="inline-flex items-center gap-2"><svg width="24" height="6" aria-hidden="true"><line x1="0" x2="24" y1="3" y2="3" stroke="#095751" strokeWidth="2" strokeDasharray="6 5" /></svg>Typical line ({matureLb} lb adult)</span>
        <span className="inline-flex items-center gap-2"><svg width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="5" fill="#F2C14E" stroke="#7A5A10" strokeWidth="2" /></svg>Your foal (lb)</span>
      </figcaption>
    </figure>
  );
}
