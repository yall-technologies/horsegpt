"use client";
import { useState } from "react";
import type { Choice } from "@core/desk/choices";
import { PickField, TextField, TickField } from "@core/desk/fields";
import { dollarsOf } from "../domain/money";
import { NOTE_KEYS, type Notes, type VisitFields } from "../domain/visit-item";
import { VisitNotes } from "./visit-notes";

type Props = { fields: VisitFields | null; horses: Choice[]; horse?: string; day: string; work: string[]; drafts: boolean; typed: () => void };

/** The boxes of one visit sheet, filled once when they are drawn. */
export function VisitBoxes({ fields: f, horses, horse, day, work, drafts, typed }: Props) {
  const [notes, setNotes] = useState<Notes>(() => Object.fromEntries(NOTE_KEYS.map((k) => [k, f?.[k] ?? ""])) as Notes);
  const [open] = useState(f), choices = [...new Set([...work, ...(open?.work ?? [])])];
  return (
    <>
      <PickField name="horse_id" label="Horse" none="Pick the horse" choices={horses} required value={open?.horse_id ?? horse} />
      <TextField name="visited_on" label="Day" type="date" required value={open?.visited_on ?? day} />
      {choices.length > 0 && <fieldset className="grid gap-1"><legend className="label">Work done</legend><div className="grid sm:grid-cols-2">{choices.map((w) => <TickField key={w} name="work" value={w} label={w} on={open?.work.includes(w)} />)}</div></fieldset>}
      <VisitNotes notes={notes} onChange={(next) => { typed(); setNotes(next); }} drafts={drafts} />
      <TextField name="charge" label="Price in dollars" money value={dollarsOf(open?.charge_cents)} />
      <TextField name="next_on" label="Due back" type="date" hint="If you leave this empty when you finish, we count it from the horse's days between visits." value={open?.next_on} />
    </>
  );
}
