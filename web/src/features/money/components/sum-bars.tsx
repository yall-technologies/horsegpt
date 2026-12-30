import { Card } from "@core/ui/card";
import { dollars } from "../domain/dollars";
import type { Sum } from "../domain/report";

const WHOLE = 100;

function Bar({ cents, max, tone }: { cents: number; max: number; tone: string }) {
  return <div className="h-2 rounded-full bg-soft" aria-hidden="true"><div className={`h-2 rounded-full ${tone}`} style={{ width: `${(cents / max) * WHOLE}%` }} /></div>;
}

/** Money in, money out and what is left for each row, with a bar for each side. The numbers are the text. */
export function SumBars({ title, rows }: { title: string; rows: Sum[] }) {
  const max = Math.max(1, ...rows.flatMap((r) => [r.in, r.out]));
  return (
    <Card>
      <h2 className="mb-3 text-[19px]">{title}</h2>
      <ul className="grid gap-4">
        {rows.map((r) => (
          <li key={r.key} className="grid gap-1">
            <span className="long-text font-semibold">{r.label}</span>
            <span className="flex flex-wrap justify-between gap-x-3 text-[15px]"><span>In <span className="num">{dollars(r.in)}</span></span><span>Out <span className="num">{dollars(r.out)}</span></span><span>Left <span className="num font-semibold">{dollars(r.in - r.out)}</span></span></span>
            <Bar cents={r.in} max={max} tone="bg-teal" />
            <Bar cents={r.out} max={max} tone="bg-gold" />
          </li>
        ))}
      </ul>
    </Card>
  );
}
