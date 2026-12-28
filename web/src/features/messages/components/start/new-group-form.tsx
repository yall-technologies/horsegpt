"use client";
import { useActionState, useEffect, useState } from "react";
import { Button } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { findPeopleToAdd } from "../../actions/find-people";
import { startGroup } from "../../actions/start-group";
import { SEARCH_MIN, SEARCH_WAIT_MS } from "../../config/ui";
import type { Pick } from "../../domain/types";
import { Said } from "../parts/said";

const NAME_MAX = 80;

export function NewGroupForm() {
  const [r, run, busy] = useActionState(startGroup, {});
  const [people, setPeople] = useState<Pick[]>([]);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ list: Pick[]; error?: string } | null>(null);
  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      const next = q.trim().length < SEARCH_MIN ? null : await findPeopleToAdd(q).catch(() => ({ list: [], error: "Search didn't work. Check your signal and try again." }));
      if (live) setFound(next);
    }, SEARCH_WAIT_MS);
    return () => { live = false; clearTimeout(t); };
  }, [q]);
  const left = found?.list.filter((p) => !people.some((x) => x.id === p.id)) ?? [];
  return (
    <form onSubmit={keepTyped(run)} className="grid gap-4">
      <div className="field"><label htmlFor="g-name">Name of the chat</label><input id="g-name" name="name" required maxLength={NAME_MAX} placeholder="For example: Saturday haul" className="input" /></div>
      {people.length ? (
        <ul aria-label="People in this chat" className="flex flex-wrap gap-2">
          {people.map((p) => <li key={p.id}><input type="hidden" name="person" value={p.id} /><Button size="sm" icon="close" aria-label={`Take ${p.title} off`} onClick={() => setPeople(people.filter((x) => x.id !== p.id))}>{p.title}</Button></li>)}
        </ul>
      ) : null}
      <div className="field"><label htmlFor="g-q">Add people</label>
        <input id="g-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} autoComplete="off" placeholder="Name or @handle" className="input" /></div>
      {found?.error ? <p role="alert" className="error-box">{found.error}</p> : null}
      {found && !found.error && !left.length ? <p role="status" className="text-muted">No one else found.</p> : null}
      {left.length ? <ul aria-label="Members found" className="grid gap-1">{left.map((p) => <li key={p.id}><button type="button" onClick={() => { setPeople([...people, p]); setQ(""); }} className="grid min-h-13 w-full rounded-[12px] border border-line bg-card px-3 py-2 text-left hover:bg-soft"><span className="font-semibold">{p.title}</span>{p.sub ? <span className="text-[14px] text-muted">{p.sub}</span> : null}</button></li>)}</ul> : null}
      <Said r={r} />
      <Button type="submit" variant="primary" disabled={busy || !people.length} className="justify-self-start">{busy ? "Starting…" : "Start the chat"}</Button>
    </form>
  );
}
