"use client";
import { useMemo, useState } from "react";

export type PickRow = { id: string; label: string; favorite?: boolean };

export function RecordPicker({ rows, onPick }: { rows: PickRow[]; onPick: (id: string) => void }) {
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const hit = rows.filter((r) => r.label.toLowerCase().includes(q.toLowerCase()));
    return [...hit.filter((r) => r.favorite), ...hit.filter((r) => !r.favorite)];
  }, [q, rows]);
  return (
    <div className="grid gap-2">
      <input className="input min-h-12" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a record" />
      <ul className="grid gap-1">
        {shown.map((r) => (
          <li key={r.id}>
            <button type="button" className="min-h-12 w-full rounded-[12px] px-3 text-left" onClick={() => onPick(r.id)}>
              {r.favorite ? "Favorite · " : ""}{r.label}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
