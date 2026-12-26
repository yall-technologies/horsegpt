"use client";
import { useId } from "react";
import { useSubmit } from "@/components/health/use-submit";
import { Field, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Button } from "@core/ui/button";
import { saveListRowAction } from "../actions/save-list-row";
import type { ListField } from "../domain/list-fields";
import type { ListKey, ListRow } from "../domain/lists";
import { ListFieldBox } from "./list-field";

/** Every box of one line, its source, and whether members see it. */
export function ListRowForm({ list, fields, row }: { list: ListKey; fields: ListField[]; row?: ListRow }) {
  const { result, pending, onSubmit } = useSubmit((fd) => saveListRowAction(null, fd)), id = useId();
  return (
    <form onSubmit={onSubmit} className="grid gap-4" aria-label={row ? `Change ${row.label}` : "Add a line"}>
      <input type="hidden" name="list" value={list} /><input type="hidden" name="id" value={row?.id ?? ""} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor={`${id}-label`} className="sm:col-span-2"><TextInput id={`${id}-label`} name="label" defaultValue={row?.label} required maxLength={120} autoComplete="off" /></Field>
        {fields.map((f) => <ListFieldBox key={f.key} field={f} value={row?.data[f.key]} id={`${id}-${f.key}`} />)}
        <Field label="Where this comes from" htmlFor={`${id}-source`}><TextInput id={`${id}-source`} name="source_label" defaultValue={row?.source_label ?? ""} maxLength={200} autoComplete="off" /></Field>
        <Field label="Link to it" htmlFor={`${id}-url`}><TextInput id={`${id}-url`} name="source_url" type="url" defaultValue={row?.source_url ?? ""} maxLength={500} autoComplete="off" /></Field>
        <Field label="Day it was checked" htmlFor={`${id}-checked`}><TextInput id={`${id}-checked`} name="checked_on" type="date" defaultValue={row?.checked_on ?? ""} /></Field>
        <label className="flex min-h-12 cursor-pointer items-center gap-2 self-end text-[16px]"><input type="checkbox" name="active" value="1" defaultChecked={row?.active ?? true} className="h-5 w-5 accent-[#095751]" />On: members see it</label>
      </div>
      <Note r={result} />
      <div><Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving..." : "Save"}</Button></div>
    </form>
  );
}
