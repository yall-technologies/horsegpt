import Link from "next/link";
import { fmtDay } from "@/lib/care-dates";
import type { News } from "../domain/news";

const DAY = "2000-01-01".length;

export function NewsList({ rows, days }: { rows: News[]; days: number }) {
  if (!rows.length) return <p className="text-muted">Nothing new in the last {days} days.</p>;
  return (
    <ul className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="horse-news">
      {rows.map((n) => (
        <li key={n.id}><Link href={n.href} className={`block min-h-12 px-4 py-3 text-ink no-underline hover:bg-side hover:text-ink ${n.urgent ? "bg-error-soft" : ""}`}>
          <span className="font-semibold long-text">{n.horse}</span> <span className="long-text">{n.words}</span> <span className="block text-[15px] text-muted tabular-nums">{fmtDay(n.at.slice(0, DAY))}</span></Link></li>
      ))}
    </ul>
  );
}
