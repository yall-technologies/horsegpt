"use client";
import { useEffect, useState } from "react";
import { SEARCH_WAIT_MS } from "../../config/ui";
import { findCards } from "../../actions/find-cards";
import type { Pick } from "../../domain/types";

type Kind = "animal" | "profile" | "event";
const LABEL: Record<Kind, string> = { animal: "Find one of your horses", profile: "Find a farm, rider or business", event: "Find an event" };

export function CardPicker({ kind, onPick }: { kind: Kind; onPick: (p: Pick) => void }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ q: string; list: Pick[]; error?: string } | null>(null);
  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      const r = await findCards(kind, q).catch(() => ({ list: [], error: "Search didn't work. Check your signal and try again." }));
      if (live) setFound({ q, ...r });
    }, SEARCH_WAIT_MS);
    return () => { live = false; clearTimeout(t); };
  }, [kind, q]);
  return (
    <div className="grid gap-3">
      <div className="field"><label htmlFor="card-q">{LABEL[kind]}</label><input id="card-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" className="input" /></div>
      {!found ? <p role="status">Loading…</p> : found.error ? <p role="alert" className="error-box">{found.error}</p> : found.list.length === 0 ? <p role="status" className="text-muted">{kind === "animal" && !found.q ? "You haven't added a horse yet." : "Nothing found. Try another name."}</p> : (
        <ul className="grid gap-1">
          {found.list.map((p) => <li key={p.id}><button type="button" onClick={() => onPick(p)} className="grid min-h-13 w-full rounded-[12px] border border-line px-3 py-2 text-left hover:bg-soft"><span className="font-semibold long-text">{p.title}</span>{p.sub ? <span className="text-[14px] text-muted">{p.sub}</span> : null}</button></li>)}
        </ul>
      )}
    </div>
  );
}
