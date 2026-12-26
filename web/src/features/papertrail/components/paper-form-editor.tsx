"use client";
import { useId, useState } from "react";
import { ReasonForm, type FormState } from "@features/admin-support";
import { Button } from "@core/ui";
import { PAPER_FORM } from "../config/limits";
import { checkPaperForm, type FormLine } from "../domain/form-lines";
import type { PaperForm, PaperKind } from "../server/read-papers";
import { savePaperFormAction } from "../services/save-paper-form-action";
import { PaperLineRow } from "./paper-line-row";

type Row = FormLine & { key: number };
const blank = (key: number): Row => ({ key, grp: "document", field: "" });

/** The editor for one kind of paper. Without `form` it makes a new one. */
export function PaperFormEditor({ form, kinds }: { form?: PaperForm; kinds: PaperKind[] }) {
  const id = useId();
  const [rows, setRows] = useState<Row[]>(() => form ? form.fields.map((line, key) => ({ ...line, key })) : [blank(0)]);
  const lines: FormLine[] = rows.map(({ grp, field, label }) => ({ grp, field, label }));
  const save = async (state: FormState, data: FormData): Promise<FormState> => {
    const problem = checkPaperForm(String(data.get("name") ?? ""), lines);
    return problem ? { error: problem } : savePaperFormAction(state, data);
  };
  return (
    <ReasonForm action={save} hidden={{ id: form?.id ?? "", fields: JSON.stringify(lines) }} idPrefix={id} rows={1}
      buttons={[{ value: "save", label: "Save", variant: "primary" }]}>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="field">
          <label htmlFor={`${id}-name`}>Name</label>
          <input id={`${id}-name`} name="name" className="input" required minLength={PAPER_FORM.nameMin} maxLength={PAPER_FORM.name} defaultValue={form?.name} />
        </div>
        <div className="field">
          <label htmlFor={`${id}-kind`}>Kind</label>
          <select id={`${id}-kind`} name="kind" className="input" required defaultValue={form?.record_type ?? ""}>
            <option value="" disabled>Pick a kind</option>
            {kinds.map((k) => <option key={k.code} value={k.code}>{k.label}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${id}-active`}>Used by the reader</label>
          <select id={`${id}-active`} name="active" className="input" defaultValue={String(form?.active ?? true)}>
            <option value="true">On</option>
            <option value="false">Off</option>
          </select>
        </div>
      </div>
      {rows.map((row, i) => (
        <PaperLineRow key={row.key} line={row} number={i + 1}
          onChange={(next) => setRows(rows.map((r) => r.key === row.key ? { ...next, key: row.key } : r))}
          onRemove={() => setRows(rows.filter((r) => r.key !== row.key))} />
      ))}
      <Button className="justify-self-start" disabled={rows.length >= PAPER_FORM.lines}
        onClick={() => setRows([...rows, blank(Math.max(-1, ...rows.map((r) => r.key)) + 1)])}>Add a line</Button>
    </ReasonForm>
  );
}
