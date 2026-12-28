"use client";
import { useId } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { TEXT, WIDE } from "../config/limits";
import { WordSelect } from "./word-select";

/** The boxes for one kind of care typed by hand. */
export function CareOne({ kinds }: { kinds: string[] }) {
  const id = useId();
  return (
    <div className="grid gap-3 md:grid-cols-2">
      <WordSelect label="Kind of care" name="kind" words={kinds} empty="Pick one" />
      <Field label="Product" htmlFor={`${id}-product`}><TextInput id={`${id}-product`} name="product" maxLength={TEXT.line} autoComplete="off" /></Field>
      <Field label="Dose" htmlFor={`${id}-dose`}><TextInput id={`${id}-dose`} name="dose" maxLength={TEXT.word} autoComplete="off" /></Field>
      <Field label="Next due" htmlFor={`${id}-due`}><TextInput id={`${id}-due`} name="next_due_on" type="date" /></Field>
      <Field label="Days before it can be sold" htmlFor={`${id}-hold`} hint="From the label. Leave empty if there are none.">
        <TextInput id={`${id}-hold`} name="hold_days" type="number" min={0} max={WIDE.holdDays} inputMode="numeric" aria-describedby={`${id}-hold-hint`} />
      </Field>
    </div>
  );
}
