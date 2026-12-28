"use client";
import { useActionState, useId } from "react";
import { Button } from "@core/ui/button";
import { FormNote, TextInput } from "@/components/care/fields";
import { gaitEditAction } from "../../actions/gait-edit";
import type { FormResult } from "../../data/action-shared";
import { EDIT_GAITS } from "../../domain/gait-edit";
import { SEC_PER_MINUTE } from "../../domain/measures";
import type { Gaits } from "../../domain/ride-core";

/** The owner's own gait times, and the way back to what GPS said. */
export function GaitEditForm({ logId, gaits, changed }: { logId: string; gaits: Gaits; changed: boolean }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(gaitEditAction, null);
  const id = useId();
  return (
    <div className="grid gap-2">
      {changed && <p className="font-semibold">Changed by you</p>}
      <details>
        <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Fix the gait times</summary>
        <form action={action} className="mt-2 grid gap-3" key={JSON.stringify(gaits)}>
          <input type="hidden" name="id" value={logId} />
          {EDIT_GAITS.map(([k, label]) => (
            <fieldset key={k} className="grid grid-cols-2 gap-3">
              <legend className="mb-1 font-semibold">{label}</legend>
              {([["min", "min", Math.floor(gaits[k] / SEC_PER_MINUTE)], ["sec", "sec", gaits[k] % SEC_PER_MINUTE]] as const).map(([part, word, v]) => (
                <div key={part} className="field">
                  <label htmlFor={`${id}-${k}-${part}`}>{label}, {word}</label>
                  <TextInput id={`${id}-${k}-${part}`} name={`${k}_${part}`} inputMode="numeric" maxLength={5} defaultValue={v} autoComplete="off" />
                </div>
              ))}
            </fieldset>
          ))}
          <Button type="submit" variant="primary" className="justify-self-start" disabled={pending}>Save gait times</Button>
        </form>
      </details>
      {changed && (
        <form action={action}>
          <input type="hidden" name="id" value={logId} /><input type="hidden" name="reset" value="1" />
          <Button type="submit" size="sm" disabled={pending}>Use the GPS numbers</Button>
        </form>
      )}
      <FormNote result={result} />
    </div>
  );
}
