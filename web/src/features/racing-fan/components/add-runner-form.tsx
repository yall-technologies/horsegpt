"use client";
import { useId } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { addRunner } from "../actions/add-runner";
import { HORSE_MAX, PERSON_MAX } from "../config/limits";

const PROGRAM_LENGTH = 3, LINE_LENGTH = 10;

/** Add one horse to a race I run. */
export function AddRunnerForm({ cardId, line }: { cardId: string; line: boolean }) {
  const id = useId();
  const box = (name: string, label: string, max: number, required = false) => (
    <Field label={label} htmlFor={`${id}-${name}`}><TextInput id={`${id}-${name}`} name={name} required={required} maxLength={max} autoComplete="off" /></Field>
  );
  return (
    <ActionForm action={addRunner} submit="Add horse" variant="secondary" hidden={{ card: cardId }}>
      <div className="grid gap-3 md:grid-cols-2">
        {box("programNo", "Program number", PROGRAM_LENGTH, true)}
        {box("horse", "Horse", HORSE_MAX, true)}
        {box("jockey", "Jockey", PERSON_MAX)}
        {box("trainer", "Trainer", PERSON_MAX)}
        {line && box("ml", "Program line (optional)", LINE_LENGTH)}
      </div>
    </ActionForm>
  );
}
