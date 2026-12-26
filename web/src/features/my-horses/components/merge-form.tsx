"use client";
import { useActionState } from "react";
import { Button } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { fmtDay } from "@/lib/care-dates";
import { mergeHorses } from "../actions/merge-horses";
import { splitHorses } from "../actions/split-horses";
import type { StoryState } from "../domain/milestone";
import { Said } from "./said";

type Props = { animalId: string; name: string; others: { id: string; label: string }[]; merges: { id: string; day: string }[]; on: boolean };

// Fold another copy into this horse, and take any earlier one apart again.
export function MergeForm({ animalId, name, others, merges, on }: Props) {
  const [did, merge, merging] = useActionState<StoryState, FormData>(mergeHorses, null);
  const [undid, split, splitting] = useActionState<StoryState, FormData>(splitHorses, null);
  return (
    <div className="grid gap-8">
      {!on ? <p className="notice">Putting copies together is switched off right now.</p> : others.length === 0 ? <p className="text-muted">You have no other horses to put together with this one.</p> : (
        <form action={merge} onSubmit={keepTyped(merge)} className="grid gap-4">
          <input type="hidden" name="animal" value={animalId} />
          <div className="field"><label htmlFor="other-copy">The other copy of {name}</label>
            <select id="other-copy" name="copy" defaultValue="" className="input min-h-12"><option value="">Pick a horse</option>{others.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></div>
          <p className="hint">Its photos, care, calendar, results, story and papers move to this page, and blanks here are filled in. The other copy leaves your list. Nothing is deleted, and you can take them apart again.</p>
          <div><Button type="submit" variant="primary" disabled={merging}>{merging ? "Saving…" : "Put them together"}</Button></div>
        </form>
      )}
      <Said s={did} />
      {merges.length > 0 && (
        <section aria-labelledby="merges" className="grid gap-3"><h2 id="merges">Put together before</h2>
          <ul className="divide-y divide-line rounded-[16px] border border-line bg-card" data-testid="merges">
            {merges.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"><span>{fmtDay(m.day.slice(0, "2026-01-01".length))}</span>
                <form action={split} onSubmit={keepTyped(split)}><input type="hidden" name="merge" value={m.id} /><Button type="submit" variant="secondary" disabled={splitting}>Take them apart</Button></form></li>))}
          </ul></section>
      )}
      <Said s={undid} />
    </div>
  );
}
