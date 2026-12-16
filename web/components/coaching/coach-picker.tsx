"use client";
import { useId, useState, useTransition } from "react";
import { findCoaches, type CoachHit } from "@/app/(app)/coaching/actions";

// Pick a coach by name. The chosen member's public handle goes in the hidden "coach_handle" field the share forms already send.
// Typing the member number still works: tap "I know their member number".
export function CoachPicker({ idPrefix, label = "Your coach" }: { idPrefix: string; label?: string }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<CoachHit[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [picked, setPicked] = useState<CoachHit | null>(null);
  const [byNumber, setByNumber] = useState(false);
  const [pending, start] = useTransition();
  const hint = useId();

  function search() {
    setErr(null);
    start(async () => {
      const r = await findCoaches(q);
      setHits(r.hits);
      setErr(r.error ?? null);
    });
  }

  if (byNumber) {
    return (
      <div className="field">
        <label htmlFor={`${idPrefix}-no`}>Coach&rsquo;s member number</label>
        <input id={`${idPrefix}-no`} name="coach_no" className="input" inputMode="numeric" pattern="[0-9]*" required maxLength={12} />
        <button type="button" onClick={() => setByNumber(false)} className="min-h-12 justify-self-start font-semibold text-teal-dark underline">Search by name instead</button>
      </div>
    );
  }
  return (
    <div className="field">
      <label htmlFor={`${idPrefix}-q`}>{label}</label>
      <input type="hidden" name="coach_handle" value={picked?.handle ?? ""} required />
      {picked ? (
        <p className="flex flex-wrap items-center gap-2 rounded-[12px] border border-teal bg-soft px-3 py-2" role="status">
          <strong>{picked.name}</strong><span className="text-muted">{picked.place}</span>
          <button type="button" onClick={() => { setPicked(null); }} className="ml-auto min-h-11 px-2 font-semibold text-teal-dark underline">Change</button>
        </p>
      ) : (
        <>
          <div className="flex gap-2">
            <input id={`${idPrefix}-q`} className="input min-w-0 flex-1" value={q} autoComplete="off" aria-describedby={hint} placeholder="Type their name"
              onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); search(); } }} />
            <button type="button" onClick={search} disabled={pending || q.trim().length < 2} className="min-h-12 rounded-[12px] bg-ink px-4 font-semibold text-white disabled:opacity-60">{pending ? "Searching…" : "Search"}</button>
          </div>
          <p id={hint} className="hint">Search members by name, then tap your coach. Riders under 18 can share only with people they follow or ride with.</p>
          {err && <p role="alert" className="error-box">{err}</p>}
          {hits && !err && hits.length === 0 && <p role="status" className="text-muted">No member found for &ldquo;{q}&rdquo;. Try a first or last name.</p>}
          {hits && hits.length > 0 && (
            <ul className="grid gap-1" aria-label="Members found">
              {hits.map((h) => (
                <li key={h.handle}>
                  <button type="button" onClick={() => setPicked(h)} className="flex min-h-12 w-full items-center gap-2 rounded-[12px] border border-line bg-card px-3 text-left hover:bg-soft">
                    <span className="font-semibold">{h.name}</span><span className="text-[14.5px] text-muted">{h.place}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <button type="button" onClick={() => setByNumber(true)} className="min-h-12 justify-self-start font-semibold text-teal-dark underline">I know their member number</button>
        </>
      )}
    </div>
  );
}
