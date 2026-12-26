import { money } from "@/lib/producer-core";
import { cardClass } from "./section";

type ClassRow = { class_id: string; class_name: string; entries: number; purse_cents: number | string };

function Bars({ title, rows }: { title: string; rows: { key: string; label: string; value: number; shown: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <figure className={cardClass}>
      <figcaption className="font-semibold">{title}</figcaption>
      <ul className="grid gap-3">
        {rows.map((r) => (
          <li key={r.key}>
            <div className="flex items-baseline gap-2"><span className="long-text min-w-0 flex-1">{r.label}</span><span className="num font-semibold">{r.shown}</span></div>
            <div aria-hidden="true" className="mt-1 h-2.5 overflow-hidden rounded-full bg-soft"><div className="h-full rounded-full bg-teal" style={{ width: `${(r.value / max) * 100}%` }} /></div>
          </li>
        ))}
      </ul>
    </figure>
  );
}

/** Entries and purse for each class, as bars with the numbers beside them. */
export function SettleBars({ rows }: { rows: ClassRow[] }) {
  if (!rows.length) return null;
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <Bars title="Entries by class" rows={rows.map((r) => ({ key: r.class_id, label: r.class_name, value: r.entries, shown: String(r.entries) }))} />
      <Bars title="Purse by class" rows={rows.map((r) => ({ key: r.class_id, label: r.class_name, value: Number(r.purse_cents), shown: money(r.purse_cents) }))} />
    </div>
  );
}
