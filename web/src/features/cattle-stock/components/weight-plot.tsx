// A small line of the weights over time. The list under it holds the same numbers.
import { daysBetween, longDate } from "@/lib/care-dates";
import type { Weight } from "../domain/types";

const BOX = { width: 320, height: 120, pad: 10, line: 3, dot: 4 } as const;

export function WeightPlot({ weights }: { weights: Weight[] }) {
  const w = [...weights].sort((a, b) => a.weighed_on.localeCompare(b.weighed_on));
  const first = w[0], last = w.at(-1);
  if (!first || !last || first.weighed_on === last.weighed_on) return null;
  const all = w.map((x) => x.weight_lb), low = Math.min(...all), spread = Math.max(...all) - low || 1, days = daysBetween(first.weighed_on, last.weighed_on);
  const x = (r: Weight) => BOX.pad + (daysBetween(first.weighed_on, r.weighed_on) / days) * (BOX.width - 2 * BOX.pad);
  const y = (r: Weight) => BOX.height - BOX.pad - ((r.weight_lb - low) / spread) * (BOX.height - 2 * BOX.pad);
  const title = `Weight from ${first.weight_lb} lb on ${longDate(first.weighed_on)} to ${last.weight_lb} lb on ${longDate(last.weighed_on)}`;
  return (
    <svg role="img" viewBox={`0 0 ${BOX.width} ${BOX.height}`} className="w-full max-w-xl text-teal">
      <title>{title}</title>
      <polyline points={w.map((r) => `${x(r)},${y(r)}`).join(" ")} fill="none" stroke="currentColor" strokeWidth={BOX.line} strokeLinejoin="round" strokeLinecap="round" />
      {w.map((r) => <circle key={r.id} cx={x(r)} cy={y(r)} r={BOX.dot} fill="currentColor" />)}
    </svg>
  );
}
