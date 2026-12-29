"use client";
import { useActionState, useId } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Button } from "@core/ui/button";
import { moveItemAction } from "../../actions/move-item";
import { LOST, type ActionResult } from "../../domain/action-result";
import { say } from "../undo-bar";

/** One date to another day, or another time. The plan itself stays as it is. */
export function MoveForm({ id, at, day, time, repeats, onDone }: { id: string; at: string; day: string; time: string; repeats: boolean; onDone: () => void }) {
  const uid = useId();
  const [r, action, pending] = useActionState<ActionResult | null, FormData>(async (_, f) => {
    const out = await moveItemAction(f).catch(() => LOST);
    if (out.ok) { say(out); onDone(); }
    return out;
  }, null);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} className="grid gap-4">
      <input type="hidden" name="id" value={id} /><input type="hidden" name="at" value={at} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="New day" htmlFor={`${uid}-to`}><TextInput id={`${uid}-to`} name="to" type="date" required defaultValue={day} /></Field>
        {time && <Field label="New time" htmlFor={`${uid}-time`}><TextInput id={`${uid}-time`} name="time" type="time" required defaultValue={time} /></Field>}
      </div>
      {repeats && <p className="text-muted">Only this one moves. To move every date, use Change.</p>}
      <Note r={r?.ok ? null : r} />
      <div><Button type="submit" variant="primary" className="max-sm:w-full" disabled={pending}>{pending ? "Moving..." : "Move it"}</Button></div>
    </form>
  );
}
