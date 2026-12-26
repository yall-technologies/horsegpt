"use client";
import { useId } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { logNoteAction } from "../actions/log-note";
import { TEXT } from "../config/limits";
import { StockForm } from "./stock-form";
import { TargetFields, type Target } from "./target-fields";

/** Writes down a health note for the animals picked. */
export function NoteForm({ target, today, offline }: { target: Target; today: string; offline: boolean }) {
  const id = useId();
  // A note is saved by animal, so no herd is offered here.
  const who = "rows" in target ? { rows: target.rows, herds: [] } : target;
  return (
    <StockForm action={logNoteAction} submit="Add health note" icon="plus" variant="secondary" keepAs={offline ? "note" : undefined}>
      <TargetFields target={who} />
      <div className="grid gap-3 md:grid-cols-[12rem_1fr]">
        <Field label="Date" htmlFor={`${id}-day`}><TextInput id={`${id}-day`} name="day" type="date" required defaultValue={today} max={today} /></Field>
        <Field label="Note" htmlFor={`${id}-note`}><TextInput id={`${id}-note`} name="note" required maxLength={TEXT.notes} placeholder="Wormed, pinkeye treated, horns wrapped" autoComplete="off" /></Field>
      </div>
    </StockForm>
  );
}
