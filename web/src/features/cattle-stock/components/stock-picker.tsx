"use client";
import { useId, useMemo, useState } from "react";
import { Button } from "@core/ui/button";
import { TextInput } from "@/components/care/fields";

export type PickAnimal = { id: string; tag: string; line: string };
/** Ticks animals by tag. Sends every ticked id in one box called `name`, so a long list posts as one field. Sorted by the caller. */
export function StockPicker({ rows, name = "ids", label = "Animals", find = "Find by tag", start = [] }: { rows: PickAnimal[]; name?: string; label?: string; find?: string; start?: string[] }) {
  const id = useId();
  const [q, setQ] = useState(""), [on, setOn] = useState<ReadonlySet<string>>(() => new Set(start));
  const shown = useMemo(() => { const need = q.trim().toLowerCase(); return need ? rows.filter((r) => `${r.tag} ${r.line}`.toLowerCase().includes(need)) : rows; }, [q, rows]);
  const flip = (list: string[], add: boolean) => setOn((old) => { const next = new Set(old); for (const x of list) if (add) next.add(x); else next.delete(x); return next; });
  const all = shown.length > 0 && shown.every((r) => on.has(r.id));
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 font-semibold">{label} <span className="num font-normal text-muted">({on.size} picked)</span></legend>
      <input type="hidden" name={name} value={[...on].join(",")} />
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`${id}-q`} className="sr-only">{find}</label>
        <TextInput id={`${id}-q`} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={find} autoComplete="off" className="min-w-0 flex-1" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (shown[0]) { flip([shown[0].id], true); setQ(""); } } }} />
        <Button size="sm" onClick={() => flip(shown.map((r) => r.id), !all)} disabled={!shown.length}>{all ? "Clear these" : "Pick all"}</Button>
      </div>
      {shown.length === 0 ? <p className="text-muted">No animal matches that.</p> : (
        <ul className="grid max-h-[50vh] gap-1 overflow-y-auto rounded-[12px] border border-line bg-card p-2 sm:grid-cols-2 lg:grid-cols-3">
          {shown.map((r) => (
            <li key={r.id}><label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-[10px] px-2 py-1 hover:bg-side">
              <input type="checkbox" checked={on.has(r.id)} onChange={(e) => flip([r.id], e.target.checked)} className="h-6 w-6 shrink-0 accent-teal" />
              <span className="min-w-0"><span className="font-semibold">{r.tag}</span>{r.line && <span className="block text-[14.5px] text-muted long-text">{r.line}</span>}</span>
            </label></li>
          ))}
        </ul>
      )}
    </fieldset>
  );
}
