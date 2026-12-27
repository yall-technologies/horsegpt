"use client";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { addNoteAction } from "../actions/add-note";
import { NOTE_KINDS, NOTE_MAX, type NoteKind } from "../domain/ground-log";

const NUMBER_CHARS = 6;

export function NoteForm({ today }: { today: string }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<Awaited<ReturnType<typeof addNoteAction>>>(addNoteAction, null);
  return (
    <form action={run} onSubmit={onSubmit} className="grid gap-3">
      <div key={s?.ok ? s.id : "new"} className="grid gap-3 sm:grid-cols-2">
        <Field label="What is it about?" htmlFor="note-kind">
          <Select id="note-kind" name="kind" defaultValue="ground">{(Object.keys(NOTE_KINDS) as NoteKind[]).map((k) => <option key={k} value={k}>{NOTE_KINDS[k]}</option>)}</Select>
        </Field>
        <Field label="Day" htmlFor="note-day"><TextInput id="note-day" name="day" type="date" required max={today} defaultValue={today} /></Field>
        <Field label="Inches that fell (optional)" htmlFor="note-inches"><TextInput id="note-inches" name="inches" inputMode="decimal" maxLength={NUMBER_CHARS} /></Field>
        <Field label="Where (optional)" htmlFor="note-where"><TextInput id="note-where" name="where" maxLength={NOTE_MAX.barn} placeholder="For example: north pasture" /></Field>
        <Field label="Note" htmlFor="note-text" className="sm:col-span-2"><TextArea id="note-text" name="note" maxLength={NOTE_MAX.note} /></Field>
      </div>
      <Note result={s} />
      <Submit pending={pending} busy="Saving…" icon="plus" className="justify-self-start">Add to log</Submit>
    </form>
  );
}
