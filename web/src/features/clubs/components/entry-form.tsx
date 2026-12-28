"use client";
import { useState } from "react";
import { DeskForm } from "@core/desk/desk-form";
import { TextField } from "@core/desk/fields";
import { addEntry } from "../actions/add-entry";
import { ENTRY_KINDS, isMoney } from "../domain/kinds";

const WHAT_MAX = 500, PLACE_MAX = 160;

/** A line for a record book, or a service entry when there is no book. */
export function EntryForm({ rider, project }: { rider: string; project?: string }) {
  const first = project ? ENTRY_KINDS[0].code : "service", [kind, setKind] = useState<string>(first);
  return (
    <DeskForm action={addEntry} submit={project ? "Add to the book" : "Add service hours"} hidden={{ rider, project, kind }} onSaved={() => setKind(first)}>
      {project && (
        <fieldset className="grid gap-1"><legend className="label">What are you adding?</legend><div className="flex flex-wrap gap-x-5">
          {ENTRY_KINDS.map((k) => <label key={k.code} className="inline-flex min-h-12 cursor-pointer items-center gap-2"><input type="radio" name="pick" checked={kind === k.code} onChange={() => setKind(k.code)} className="h-6 w-6 accent-[var(--color-teal)]" />{k.name}</label>)}
        </div></fieldset>
      )}
      <TextField name="day" label="Day" type="date" required />
      <TextField name="what" label="What happened" max={WHAT_MAX} required />
      {!isMoney(kind) && <TextField name="hours" label="Hours" money required={kind !== "done"} placeholder="1.5" />}
      {isMoney(kind) && <TextField name="amount" label="Dollars" money required />}
      <TextField name="place" label="Where" max={PLACE_MAX} />
    </DeskForm>
  );
}
