"use client";
import { useRouter } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { Button } from "@core/ui/button";
import { saveMadeApp } from "../actions/made-save";
import type { MadeHead } from "../domain/blocks";
import { blocksFrom, movePart, newPart, removePart, type HeadDraft, type Part } from "../domain/made-draft-model";
import { problemsOf } from "../domain/made-problems";
import { madeHref } from "../domain/resolve-apps";
import { BuilderAdd } from "./builder-add";
import { BuilderHead } from "./builder-head";
import { BuilderPart } from "./builder-part";
import { MadePreview } from "./made-preview";
import { useAppCall } from "./use-app-call";

const WHAT_MAX = 300;
const NO_PROBLEMS = {};

/** Puts an app together: its name and look, then its parts in order. Saving keeps it as a draft only the maker sees. */
export function MadeBuilder({ id, head: head0, parts: parts0, shared, whatChanged }: { id: string | null; head: HeadDraft; parts: readonly Part[]; shared: boolean; whatChanged: string }) {
  const router = useRouter();
  const boxId = useId();
  const [head, setHead] = useState(head0);
  const [parts, setParts] = useState<readonly Part[]>(parts0);
  const [what, setWhat] = useState(whatChanged);
  const [touched, setTouched] = useState(false);
  const [tried, setTried] = useState(false);
  const [looking, setLooking] = useState(false);
  const { error, busy, run } = useAppCall();
  const bad = tried ? problemsOf(head, parts) : null;

  useEffect(() => {
    if (!touched) return;
    const stay = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", stay);
    return () => window.removeEventListener("beforeunload", stay);
  }, [touched]);

  const change = (next: readonly Part[]) => { setParts(next); setTouched(true); };
  const edit = (part: string, patch: Partial<Part>) => change(parts.map((p) => (p.id === part ? { ...p, ...patch } : p)));
  const save = () => {
    setTried(true);
    if (problemsOf(head, parts).any) return;
    run(() => saveMadeApp(id, head as MadeHead, blocksFrom(parts), what), (saved) => { setTouched(false); router.push(madeHref(saved)); router.refresh(); });
  };
  return (
    <form noValidate className="grid grid-cols-1 gap-6" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <BuilderHead head={head} bad={bad?.head ?? NO_PROBLEMS} onChange={(patch) => { setHead((h) => ({ ...h, ...patch })); setTouched(true); }} />
      <section aria-labelledby={`${boxId}-parts`} className="grid grid-cols-1 gap-3">
        <h2 id={`${boxId}-parts`}>What&rsquo;s in it</h2>
        <p className="text-muted">Members see these from top to bottom.</p>
        {parts.length > 0 && (
          <ol className="grid grid-cols-1 gap-3">
            {parts.map((p, at) => (
              <BuilderPart key={p.id} part={p} parts={parts} bad={bad?.parts[p.id] ?? NO_PROBLEMS} first={at === 0} last={at === parts.length - 1}
                onChange={(patch) => edit(p.id, patch)} onMove={(by) => change(movePart(parts, p.id, by))} onRemove={() => change(removePart(parts, p.id))} />
            ))}
          </ol>
        )}
        <BuilderAdd hasHistory={parts.some((p) => p.type === "history")} onAdd={(type) => change([...parts, newPart(type, parts)])} />
      </section>
      <section className="grid grid-cols-1 gap-3">
        <Button className="justify-self-start" icon="eye" aria-expanded={looking} disabled={!parts.length} onClick={() => setLooking(!looking)}>{looking ? "Close the look" : "See how it looks"}</Button>
        {looking && <MadePreview blocks={blocksFrom(parts)} />}
      </section>
      {shared && (
        <div className="field">
          <label htmlFor={`${boxId}-what`}>What did you change? (optional)</label>
          <textarea id={`${boxId}-what`} className="input" rows={2} maxLength={WHAT_MAX} value={what} onChange={(e) => { setWhat(e.target.value); setTouched(true); }} />
        </div>
      )}
      {bad?.any && <p role="alert" className="error-box">{bad.form ?? "Some boxes still need fixing. They are marked above."}</p>}
      {error && <p role="alert" className="error-box">{error}</p>}
      <Button type="submit" variant="primary" className="justify-self-start" disabled={busy}>{busy ? "Saving" : "Save my app"}</Button>
    </form>
  );
}
