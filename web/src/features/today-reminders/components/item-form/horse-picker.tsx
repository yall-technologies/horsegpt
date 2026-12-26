"use client";
import { useState } from "react";
import { TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import type { HorseGroup, Named } from "../../data/item-types";

const SEARCH_FROM = 6;

/** Tick one horse, several, or none. Each ticked horse goes on the same date. */
export function HorsePicker({ horses, picked, onPick, hint, legend = "Which horses", groups = [] }: { horses: Named[]; picked: string[]; onPick: (ids: string[]) => void; hint: string; legend?: string; groups?: HorseGroup[] }) {
  const [q, setQ] = useState("");
  const find = q.trim().toLowerCase();
  const shown = find ? horses.filter((h) => h.name.toLowerCase().includes(find)) : horses;
  const toggle = (id: string) => onPick(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 font-semibold">{legend}</legend>
      <p className="hint">{picked.length ? `${picked.length} ${picked.length === 1 ? "horse" : "horses"} picked.` : hint}</p>
      {horses.length > SEARCH_FROM && <TextInput type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your horses" aria-label="Search your horses" />}
      {horses.length > 1 && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => onPick(horses.map((h) => h.id))}>All {horses.length}</Button>
          {groups.map((g) => <Button key={g.key} size="sm" onClick={() => onPick(g.ids)}><span>{g.label}</span> <span>{g.ids.length}</span></Button>)}
          {picked.length > 0 && <Button size="sm" variant="ghost" onClick={() => onPick([])}>Clear</Button>}
        </div>
      )}
      <div className="max-h-[280px] overflow-y-auto rounded-[14px] border border-line bg-card">
        {shown.map((h) => (
          <label key={h.id} className="flex min-h-14 cursor-pointer items-center gap-3 border-b border-line px-4 last:border-b-0 hover:bg-soft">
            <input type="checkbox" className="h-6 w-6 shrink-0 accent-[var(--color-teal)]" checked={picked.includes(h.id)} onChange={() => toggle(h.id)} />
            <span className="min-w-0 long-text">{h.name}</span>
          </label>
        ))}
        {!shown.length && <p className="px-4 py-3 text-muted">No horse by that name.</p>}
      </div>
      {picked.map((id) => <input key={id} type="hidden" name="horse" value={id} />)}
    </fieldset>
  );
}
