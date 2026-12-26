"use client";
import { useActionState } from "react";
import { Button, ConfirmButton, buttonClass } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { addNumber } from "../actions/add-number";
import { removeNumber } from "../actions/remove-number";
import { TEXT } from "../config/limits";
import { NUMBER_KINDS, wordFor } from "../domain/horse-words";
import type { NumberState } from "../domain/number-words";
import type { HorseNumber } from "../domain/horse-number";

const Said = ({ s }: { s: NumberState }) => (s ? <p role={s.ok ? "status" : "alert"} className={s.ok ? "notice" : "error-box"}>{s.message}</p> : null);

export function HorseNumbers({ animalId, numbers, canEdit }: { animalId: string; numbers: HorseNumber[]; canEdit: boolean }) {
  const [added, add, adding] = useActionState<NumberState, FormData>(addNumber, null);
  const [removed, remove, removing] = useActionState<NumberState, FormData>(removeNumber, null);
  if (!canEdit && !numbers.length) return null;
  return (
    <section aria-labelledby="numbers" className="grid gap-3" data-testid="horse-numbers">
      <h2 id="numbers">Papers and ID numbers</h2>
      {numbers.length === 0 ? <p className="text-muted">No numbers yet. Add the registration, microchip, tattoo or brand.</p> : (
        <ul className="divide-y divide-line rounded-[16px] border border-line bg-card">
          {numbers.map((n) => (
            <li key={n.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
              <span className="min-w-0"><span className="block text-[15px] text-muted">{[wordFor(NUMBER_KINDS, n.kind), n.registry].filter(Boolean).join(" · ")}</span><span className="font-semibold long-text num">{n.value}</span></span>
              {canEdit && (
                <form action={remove}><input type="hidden" name="id" value={n.id} />
                  <ConfirmButton className={buttonClass("secondary")} label="Remove" confirmLabel="Tap again to remove" aria={`Remove ${wordFor(NUMBER_KINDS, n.kind)} ${n.value}`} disabled={removing} /></form>
              )}
            </li>
          ))}
        </ul>
      )}
      <Said s={removed} />
      {canEdit && (
        <details className="rounded-[14px] border border-line bg-side">
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">Add a number</summary>
          <form key={numbers.length} action={add} onSubmit={keepTyped(add)} className="grid gap-3 p-4 pt-1 sm:grid-cols-3">
            <input type="hidden" name="animal" value={animalId} />
            <div className="field"><label htmlFor="number-kind">Kind</label>
              <select id="number-kind" name="kind" className="input min-h-12">{NUMBER_KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
            <div className="field"><label htmlFor="number-value">Number</label><input id="number-value" name="value" className="input min-h-12" maxLength={TEXT.number} autoComplete="off" /></div>
            <div className="field"><label htmlFor="number-registry">Registry <span className="font-normal text-muted">if any</span></label>
              <input id="number-registry" name="registry" className="input min-h-12" maxLength={TEXT.registry} autoComplete="off" /></div>
            <Button type="submit" variant="primary" disabled={adding} className="max-sm:w-full sm:justify-self-start">{adding ? "Saving…" : "Add number"}</Button>
          </form>
        </details>
      )}
      <Said s={added} />
      {canEdit && <p className="text-[15px] text-muted">Members see only the registration number. Owners and people with Can edit see the rest.</p>}
    </section>
  );
}
