import type { Gaits } from "../../domain/ride-core";
import { clock } from "../../domain/ride-core";
import { MS_PER_SECOND } from "@core/config/units";

const PARTS = [
  ["walk_s", "Walk", "#B9DCD6"],
  ["trot_s", "Trot", "#6FB3A9"],
  ["canter_s", "Canter", "#2E8A80"],
  ["gallop_s", "Gallop", "#08524C"],
] as const;

// Time in each gait as one bar, with the minutes in words underneath (never color alone).
export function GaitBar({ gaits }: { gaits: Gaits | null }) {
  const total = gaits ? PARTS.reduce((s, [k]) => s + (gaits[k] ?? 0), 0) : 0;
  if (!gaits || total <= 0) return <p className="text-muted">No gait estimate for this ride (not enough moving GPS points).</p>;
  return (
    <div className="grid gap-2">
      <div className="flex h-5 w-full overflow-hidden rounded-full border border-line" aria-hidden="true">
        {PARTS.map(([k, , c]) => (gaits[k] ?? 0) > 0 && <span key={k} style={{ width: `${((gaits[k] ?? 0) / total) * 100}%`, background: c }} />)}
      </div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-1 text-[15px] sm:grid-cols-4">
        {PARTS.map(([k, label, c]) => (
          <li key={k} className="flex items-center gap-2">
            <span aria-hidden="true" className="inline-block h-3 w-3 rounded-sm" style={{ background: c }} />
            <span><span className="font-semibold">{label}</span> {clock((gaits[k] ?? 0) * MS_PER_SECOND)} ({Math.round(((gaits[k] ?? 0) / total) * 100)}%)</span>
          </li>
        ))}
      </ul>
      <p className="hint text-[14px] text-muted">Estimated from GPS speed: walk under 5 mph (8 km/h), trot under 10 mph (16 km/h), canter under 15.7 mph (25 km/h), gallop above. Every horse is a little different.</p>
    </div>
  );
}
