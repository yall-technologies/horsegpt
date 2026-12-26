"use client";
import { useActionState, useId, useState } from "react";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Button } from "@core/ui/button";
import { doneAction } from "../../actions/mark-item-done";
import { LOST, type DoneResult } from "../../domain/action-result";
import type { Named } from "../../data/item-types";
import { HorsePicker } from "../item-form/horse-picker";
import { say } from "../undo-bar";

const NOTE_LIMIT = 1000;
const PRODUCT_LIMIT = 120;

/** Done with the details: the day, which horses, what was used, and when the next one is. Everything is filled in already. */
export function DoneForm({ id, at, today, horses, logs, nextOn, onDone }: { id: string; at: string; today: string; horses: Named[]; logs: boolean; nextOn: string | null; onDone: () => void }) {
  const uid = useId();
  const [picked, setPicked] = useState(horses.map((h) => h.id));
  const [r, action, pending] = useActionState<DoneResult | null, FormData>(async (_, f) => {
    const out = await doneAction(f).catch(() => LOST);
    if (out.ok) { say(out); onDone(); }
    return out;
  }, null);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="grid gap-4">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="at" value={at} />
      <Field label="Day it was done" htmlFor={`${uid}-on`}><TextInput id={`${uid}-on`} name="done_on" type="date" required max={today} defaultValue={today} /></Field>
      {horses.length > 1 && <><input type="hidden" name="pick_horses" value="1" /><HorsePicker horses={horses} picked={picked} onPick={setPicked} legend="Which horses got it" hint="Pick at least one. The rest stay due." /></>}
      {logs && <Field label="Product or who did it (optional)" htmlFor={`${uid}-product`}><TextInput id={`${uid}-product`} name="product" maxLength={PRODUCT_LIMIT} autoComplete="off" /></Field>}
      <Field label="Note (optional)" htmlFor={`${uid}-note`}><TextArea id={`${uid}-note`} name="note" maxLength={NOTE_LIMIT} /></Field>
      {nextOn && <Field label="Next one" htmlFor={`${uid}-next`} hint="Clear it if there isn't a next one."><TextInput id={`${uid}-next`} name="next_on" type="date" defaultValue={nextOn} aria-describedby={`${uid}-next-hint`} /></Field>}
      <Note r={r?.ok ? null : r} />
      <div><Button type="submit" variant="primary" icon="check" className="max-sm:w-full" disabled={pending}>{pending ? "Saving..." : "Mark done"}</Button></div>
    </form>
  );
}
