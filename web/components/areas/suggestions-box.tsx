"use client";
import { SureButton } from "@core/ui/confirm-button";
import { useActionState, useState, useTransition } from "react";
import { addSuggestionAction, deleteSuggestionAction, voteSuggestionAction, type SuggestResult } from "@/app/(app)/areas/[slug]/suggestion-actions";
import { Button } from "@core/ui/button";
import { Icon } from "@core/ui/icons";

export type SuggestionRow = { id: string; body: string; author_name: string | null; mine: boolean; score: number; my_vote: number };

// A suggestions box for one area: post an idea, vote up or down (one vote each, tap again to take it back). Best-voted first.
export function SuggestionsBox({ area, areaName, rows, state }: { area: string; areaName: string; rows: SuggestionRow[]; state: "ok" | "missing" | "error" }) {
  const [res, run, pending] = useActionState<SuggestResult | null, FormData>(addSuggestionAction, null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, start] = useTransition();

  const vote = (r: SuggestionRow, v: 1 | -1) => start(async () => { const x = await voteSuggestionAction(r.id, r.my_vote === v ? 0 : v, area); setMsg(x.ok ? null : x.message); });
  const del = (r: SuggestionRow) => start(async () => { const x = await deleteSuggestionAction(r.id, area); setMsg(x.ok ? null : x.message); });

  return (
    <section aria-labelledby="h-sug" className="min-w-0">
      <h2 id="h-sug" className="mb-1">Suggestions for {areaName.toLowerCase()}</h2>
      <p className="mb-2.5 text-[16px] text-muted md:text-[15px]">Tell us what this area should do. Vote up the ideas you want and down the ones you don&apos;t. The most wanted are at the top.</p>
      {state === "error" && <p role="alert" className="mb-3 rounded-[12px] border border-error-line bg-error-soft p-3">Suggestions didn&apos;t load. It may be a weak signal. Reload to try again.</p>}
      {state === "missing" ? (
        <p className="rounded-[16px] border border-line bg-card p-4 text-muted">The suggestions box isn&apos;t switched on yet.</p>
      ) : (
        <>
          <form action={run} className="mb-3 grid gap-2 rounded-[16px] border border-line bg-card p-4">
            <input type="hidden" name="area" value={area} />
            <div className="field">
              <label htmlFor="sug-body">Your suggestion</label>
              <textarea id="sug-body" name="body" className="input" rows={3} maxLength={500} required placeholder="For example: remind me when a shot is due for every horse at once" />
            </div>
            {res && <p role={res.ok ? "status" : "alert"} className={res.ok ? "text-ok" : "error-box"}>{res.message}</p>}
            <Button type="submit" variant="secondary" icon="plus" disabled={pending} className="sm:justify-self-start">{pending ? "Posting…" : "Post suggestion"}</Button>
          </form>
          {msg && <p role="alert" className="error-box mb-2">{msg}</p>}
          {rows.length === 0 ? (
            <p className="rounded-[16px] border border-line bg-card p-4 text-muted">No suggestions yet. Yours could be the first.</p>
          ) : (
            <ul className="overflow-hidden rounded-[16px] border border-line bg-card">
              {rows.map((r) => (
                <li key={r.id} className="flex items-start gap-3 border-b border-line px-3 py-3 last:border-b-0">
                  <div className="flex shrink-0 flex-col items-center">
                    <button type="button" onClick={() => vote(r, 1)} disabled={busy} aria-pressed={r.my_vote === 1} aria-label="Vote up"
                      className={`grid h-11 w-11 place-items-center rounded-[10px] ${r.my_vote === 1 ? "bg-teal text-white" : "text-muted hover:bg-soft"}`}><Icon name="chevronDown" className="rotate-180" /></button>
                    <span className="num font-semibold" aria-label={`Score ${r.score}`}>{r.score}</span>
                    <button type="button" onClick={() => vote(r, -1)} disabled={busy} aria-pressed={r.my_vote === -1} aria-label="Vote down"
                      className={`grid h-11 w-11 place-items-center rounded-[10px] ${r.my_vote === -1 ? "bg-ink text-white" : "text-muted hover:bg-soft"}`}><Icon name="chevronDown" /></button>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="long-text">{r.body}</p>
                    <p className="text-[14.5px] text-muted">{r.mine ? "You" : r.author_name ?? "A member"}
                      {r.mine && <SureButton variant="ghost" size="sm" again="Tap again to delete" onClick={() => del(r)} disabled={busy} className="ml-3">Delete</SureButton>}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
