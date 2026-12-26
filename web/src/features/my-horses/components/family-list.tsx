import Link from "next/link";
import type { Relative } from "../domain/pedigree";

/** A short list of related horses under one heading, with where the rest are when some are left out. */
export function FamilyList({ title, rows, most, rest, note }: { title: string; rows: Relative[]; most: number; rest?: string; note?: string }) {
  if (!rows.length) return null;
  return (
    <div className="grid gap-2">
      <h3>{title} <span className="font-normal text-muted tabular-nums">{rows.length}</span></h3>
      <ul className="grid gap-2 sm:grid-cols-2">
        {rows.slice(0, most).map((r) => (
          <li key={r.href}><Link href={r.href} className="flex min-h-12 items-center justify-between gap-3 rounded-[12px] border border-line bg-card px-4 py-2 text-ink no-underline hover:bg-side hover:text-ink">
            <span className="font-semibold long-text">{r.name}</span><span className="text-muted tabular-nums">{r.year}</span></Link></li>
        ))}
      </ul>
      {rows.length > most && rest && <p><Link href={rest} className="inline-flex min-h-12 items-center underline">See all {rows.length}</Link></p>}
      {note && <p className="text-[15px] text-muted">{note}</p>}
    </div>
  );
}
