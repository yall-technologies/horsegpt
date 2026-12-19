"use client";
import { useActionState, useId } from "react";
import { noteAction, type FormState } from "../posts/social-actions";
import { buttonClass } from "@core/ui";

// SOC-13: a private note about a person. Only you (and your HorseGPT helper) can read it. Empty = delete.
export function NoteForm({ kind, id, note, name, max }: { kind: "member" | "profile" | "animal"; id: string; note: string; name: string; max: number }) {
  const [s, action, pending] = useActionState<FormState, FormData>(noteAction, { text: note });
  const key = useId();
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="id" value={id} />
      <label htmlFor={`${key}-note`} className="font-semibold">Your private note about {name}</label>
      <textarea id={`${key}-note`} name="note" rows={3} maxLength={max} defaultValue={s.text ?? note} key={s.text ?? note}
        placeholder="For example: met at the Abilene show, sells good hay" className="input" aria-describedby={`${key}-hint`} />
      <p id={`${key}-hint`} className="text-[14.5px] text-muted">Only you can see this. {name} is never told. Clear it and save to delete it.</p>
      {s.error && <p role="alert" className="error-box">{s.error}</p>}
      {s.done && !s.error && <p role="status" className="text-[15px] font-semibold text-ok">Saved.</p>}
      <button type="submit" disabled={pending} className={buttonClass("secondary", "sm", "justify-self-start")}>{pending ? "Saving…" : "Save note"}</button>
    </form>
  );
}
