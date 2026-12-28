"use client";
import { useId } from "react";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { TEXT } from "../config/limits";

/** Lot number, who gave it and notes, folded away until wanted. */
export function CareMore() {
  const id = useId();
  return (
    <details className="rounded-[12px] border border-line px-3">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">Lot number, who gave it, notes</summary>
      <div className="grid gap-3 pb-3 md:grid-cols-2">
        <Field label="Lot number" htmlFor={`${id}-lot`}><TextInput id={`${id}-lot`} name="lot_number" maxLength={TEXT.word} autoComplete="off" /></Field>
        <Field label="Who gave it" htmlFor={`${id}-by`}><TextInput id={`${id}-by`} name="given_by" maxLength={TEXT.line} autoComplete="off" /></Field>
        <Field label="Notes" htmlFor={`${id}-notes`} className="md:col-span-2"><TextArea id={`${id}-notes`} name="notes" maxLength={TEXT.body} /></Field>
      </div>
    </details>
  );
}
