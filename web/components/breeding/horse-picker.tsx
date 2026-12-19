"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useId, useState, useTransition } from "react";
import { findHorsesAction, type HorsePick } from "@/app/(app)/breeding/actions-lookup";
import { Button } from "@core/ui/button";
import { Field, Select, TextInput } from "@/components/care/fields";

export type MyPick = { ref: string; label: string };

/** Pick one side of a planned cross: one of my horses, or a registry horse by name. Updates the address (?m= / ?s=). */
export function HorsePicker({ param, title, mine, current }: { param: "m" | "s"; title: string; mine: MyPick[]; current: { ref: string; name: string } | null }) {
  const id = useId();
  const router = useRouter();
  const sp = useSearchParams();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<HorsePick[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const go = (ref: string, name?: string) => {
    const next = new URLSearchParams(sp.toString());
    if (ref) next.set(param, ref); else next.delete(param);
    if (name) next.set(`${param}n`, name); else next.delete(`${param}n`);
    start(() => router.push(`/breeding/plan?${next.toString()}`));
  };
  const find = () => start(async () => {
    try { const r = await findHorsesAction(q); setHits(r.hits); setProblem(r.problem); }
    catch { setHits([]); setProblem("No signal: the search didn't run."); }
  });
  return (
    <fieldset className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
      <legend className="sr-only">{title}</legend>
      <p className="text-[19px] font-bold" aria-hidden="true">{title}</p>
      {current && <p className="rounded-[12px] border-[1.5px] border-teal bg-teal-soft px-3 py-2 font-semibold long-text">{current.name}</p>}
      {mine.length > 0 && (
        <Field label="From my horses" htmlFor={`${id}-mine`}>
          <Select id={`${id}-mine`} value={mine.some((m) => m.ref === current?.ref) ? current!.ref : ""} onChange={(e) => go(e.target.value)}>
            <option value="">Pick one</option>
            {mine.map((m) => <option key={m.ref} value={m.ref}>{m.label}</option>)}
          </Select>
        </Field>
      )}
      <div className="grid gap-2">
        <label htmlFor={`${id}-q`} className="text-[15px] font-semibold">Or find in the registry</label>
        <div className="flex gap-2">
          <TextInput id={`${id}-q`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Registered name" autoComplete="off"
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); find(); } }} />
          <Button variant="secondary" icon="search" onClick={find} disabled={busy || q.trim().length < 2}>Find</Button>
        </div>
        <div aria-live="polite" className="grid gap-2">
          {problem && <p className="text-[15px]">{problem}</p>}
          {hits && !hits.length && !problem && <p className="text-[15px]">No registry horse by that name.</p>}
          {hits?.map((h) => (
            <button key={h.ref} type="button" onClick={() => go(h.ref, h.name)} className="flex min-h-14 items-center gap-3 rounded-[14px] border-[1.5px] border-line bg-card px-4 py-2.5 text-left hover:bg-soft">
              <span className="min-w-0 flex-1"><span className="block font-semibold long-text">{h.name}</span><span className="block text-[14px] text-muted">{h.line}</span></span>
            </button>
          ))}
        </div>
      </div>
    </fieldset>
  );
}
