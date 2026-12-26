"use client";
import { useState } from "react";

/** Tick boxes for people on a team, with one box that ticks everyone. Sends "users" once per person. */
export function PeoplePicker({ group, people }: { group: string; people: { id: string; name: string }[] }) {
  const [picked, setPicked] = useState<string[]>([]);
  const all = people.length > 0 && picked.length === people.length;
  const row = "flex min-h-11 items-center gap-3 long-text";
  return (
    <fieldset aria-describedby={`${group}-count`} className="grid gap-1">
      <legend className="mb-1 font-semibold">Who</legend>
      <div className="grid max-h-80 gap-1 overflow-y-auto rounded-[12px] border border-line p-3">
        <label className={`${row} font-semibold`}>
          <input type="checkbox" checked={all} onChange={(e) => setPicked(e.target.checked ? people.map((p) => p.id) : [])} className="h-5 w-5 shrink-0" />Everyone
        </label>
        {people.map((p) => (
          <label key={p.id} className={row}>
            <input type="checkbox" name="users" value={p.id} checked={picked.includes(p.id)} className="h-5 w-5 shrink-0"
              onChange={(e) => setPicked((v) => (e.target.checked ? [...v, p.id] : v.filter((x) => x !== p.id)))} />{p.name}
          </label>
        ))}
      </div>
      <p id={`${group}-count`} className="text-[14px] text-muted">{picked.length} picked</p>
    </fieldset>
  );
}
