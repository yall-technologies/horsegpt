"use client";
import { useId } from "react";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { savePackingListAction } from "../actions/save-packing-list";
import type { FormResult } from "../domain/form";
import { PACKING_MAX } from "../domain/packing";

const ROWS = 8;

export function PackingListForm({ list, start = [] }: { list?: { id: string; name: string; items: string[] }; start?: string[] }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(savePackingListAction, null);
  const id = useId();
  return (
    <form action={run} onSubmit={onSubmit} className="grid gap-3">
      {list && <input type="hidden" name="list" value={list.id} />}
      <Field label="List name" htmlFor={`${id}n`}><TextInput id={`${id}n`} name="name" required maxLength={PACKING_MAX.name} defaultValue={list?.name} /></Field>
      <Field label="What to pack" htmlFor={`${id}i`} hint="One thing on each line">
        <TextArea id={`${id}i`} name="items" required rows={ROWS} aria-describedby={`${id}i-hint`} defaultValue={(list?.items ?? start).join("\n")} />
      </Field>
      <Note result={s} />
      <Submit pending={pending} busy="Saving…" icon="check" className="justify-self-start">Save list</Submit>
    </form>
  );
}
