"use client";
import { useId } from "react";
import { Button } from "@core/ui";
import { PAPER_FORM } from "../config/limits";
import { GROUPS, type FormLine } from "../domain/form-lines";

/** One line on a kind of paper: its group, code, the words shown, and remove. */
export function PaperLineRow({ line, number, onChange, onRemove }: {
  line: FormLine; number: number; onChange: (next: FormLine) => void; onRemove: () => void;
}) {
  const id = useId();
  return (
    <fieldset className="grid gap-2 rounded-[12px] border border-line p-3 sm:grid-cols-3">
      <legend className="px-1 text-muted">Line {number}</legend>
      <div className="field">
        <label htmlFor={`${id}-grp`}>Group</label>
        <select id={`${id}-grp`} className="input" value={line.grp} onChange={(e) => onChange({ ...line, grp: e.target.value })}>
          {GROUPS.map(([value, words]) => <option key={value} value={value}>{words}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor={`${id}-code`}>Code</label>
        <input id={`${id}-code`} className="input" value={line.field} maxLength={PAPER_FORM.code} autoCapitalize="none" spellCheck={false}
          onChange={(e) => onChange({ ...line, field: e.target.value })} />
      </div>
      <div className="field">
        <label htmlFor={`${id}-words`}>Words shown</label>
        <input id={`${id}-words`} className="input" value={line.label ?? ""} maxLength={PAPER_FORM.words}
          onChange={(e) => onChange({ ...line, label: e.target.value })} />
      </div>
      <Button size="sm" className="justify-self-start" onClick={onRemove} aria-label={`Remove line ${number}`}>Remove</Button>
    </fieldset>
  );
}
