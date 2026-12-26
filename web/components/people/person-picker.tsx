"use client";
import { useEffect, useId, useRef, useState } from "react";
import { findCoaches, type CoachHit } from "@/app/(app)/coaching/actions";

// Type-to-search member picker. Search by name as you type (two letters or more); tap a person to choose them.
// The chosen member's public handle goes in a hidden field (default name "person_handle"), never a member number.
export function PersonPicker({ idPrefix, label, fieldName = "person_handle", hint, required = true, onPick, find = findCoaches, startText = "" }: {
  idPrefix: string; label: string; fieldName?: string; hint?: string; required?: boolean; onPick?: (p: CoachHit | null) => void;
  /** Where to look: members (the default), or members and business pages (findOwners). */
  find?: (q: string) => Promise<{ hits: CoachHit[]; error?: string }>; startText?: string;
}) {
  const [q, setQ] = useState(startText);
  const [hits, setHits] = useState<CoachHit[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [picked, setPicked] = useState<CoachHit | null>(null);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const hintId = useId();

  useEffect(() => {
    const term = q.trim().replace(/^@/, "");
    const n = ++seq.current;
    const t = setTimeout(async () => {
      if (term.length < 2) { setHits(null); setErr(null); setBusy(false); return; }
      setBusy(true);
      const r = await find(term).catch(() => ({ hits: [] as CoachHit[], error: "Search didn't work. Check your signal and try again." }));
      if (n !== seq.current) return;
      setHits(r.hits); setErr(r.error ?? null); setBusy(false);
    }, 250);
    return () => clearTimeout(t);
  }, [q, find]);

  const choose = (p: CoachHit | null) => { setPicked(p); onPick?.(p); if (!p) { setQ(""); setHits(null); } };

  return (
    <div className="field">
      <label htmlFor={`${idPrefix}-q`}>{label}</label>
      <input type="hidden" name={fieldName} value={picked?.handle ?? ""} required={required} />
      {picked ? (
        <p className="flex flex-wrap items-center gap-2 rounded-[12px] border border-teal bg-soft px-3 py-2" role="status">
          <strong>{picked.name}</strong><span className="text-muted">{picked.place}</span>
          <button type="button" onClick={() => choose(null)} className="ml-auto min-h-11 px-2 font-semibold text-teal-dark underline">Change</button>
        </p>
      ) : (
        <>
          <input id={`${idPrefix}-q`} type="search" className="input" value={q} autoComplete="off" aria-describedby={hintId} placeholder="Start typing a name"
            onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} />
          <p id={hintId} className="hint">{hint ?? "Type a name, then tap the person. You never need a member number."}</p>
          {busy && <p role="status" className="text-muted">Searching…</p>}
          {err && <p role="alert" className="error-box">{err}</p>}
          {!busy && hits && !err && hits.length === 0 && <p role="status" className="text-muted">No member found for &ldquo;{q}&rdquo;. Try a first or last name.</p>}
          {hits && hits.length > 0 && (
            <ul className="grid gap-1" aria-label="Members found">
              {hits.map((h) => (
                <li key={h.handle}>
                  <button type="button" onClick={() => choose(h)} className="flex min-h-12 w-full items-center gap-2 rounded-[12px] border border-line bg-card px-3 text-left hover:bg-soft">
                    <span className="font-semibold">{h.name}</span><span className="text-[14.5px] text-muted">{h.place}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
