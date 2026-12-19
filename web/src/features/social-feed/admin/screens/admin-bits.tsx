import type { ReactNode } from "react";
import type { Loaded } from "@core/data/safe";
import { LoadFailed } from "../../posts/states";

export function Block<T>({ title, list, what, children }: { title: string; list: Loaded<T>; what: string; children: ReactNode }) {
  return (
    <section className="grid gap-3 rounded-[16px] border border-line bg-card p-4" aria-label={title}>
      <h2 className="text-[19px] font-bold">{title}</h2>
      {list.state === "missing" ? <p className="text-muted">This isn&rsquo;t switched on yet.</p> : list.state === "error" ? <LoadFailed what={what} href="/admin/social" /> : children}
    </section>
  );
}

export function Rows<T>({ rows, row, empty = "Nothing here yet." }: { rows: T[]; row: (r: T) => ReactNode; empty?: string }) {
  return rows.length === 0 ? <p className="text-muted">{empty}</p> : <ul className="grid gap-3">{rows.map(row)}</ul>;
}
