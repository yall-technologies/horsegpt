"use client";
import { useId, type ChangeEvent } from "react";
import { FIELD_KINDS, TOTAL_WAYS } from "../domain/blocks";
import { FIELD_KIND_WORDS, TOTAL_WORDS } from "../domain/admin-words";
import { isNumberBox, type Part } from "../domain/made-draft-model";
import { MADE_LINKS } from "../domain/made-links";
import type { FieldProblems } from "../domain/made-problems";
import { BuilderBox, boxProps } from "./builder-box";

const LABEL_MAX = 80, TEXT_MAX = 2000, HINT_MAX = 160, UNIT_MAX = 40;
type Typed = ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>;

/** The boxes each kind of part needs. Only the ones that count for it show. */
export function BuilderPartBoxes({ part, parts, bad, onChange }: { part: Part; parts: readonly Part[]; bad: FieldProblems; onChange: (patch: Partial<Part>) => void }) {
  const id = useId();
  const box = (at: string) => boxProps(`${id}-${at}`, bad[at]);
  const put = (at: keyof Part) => (e: Typed) => onChange({ [at]: e.target.value } as Partial<Part>);
  const numbers = parts.filter(isNumberBox);
  if (part.type === "history") return <p className="text-muted">Shows what each member saved. They only see their own.</p>;
  if (part.type === "words") return <BuilderBox id={`${id}-text`} label="The words" bad={bad.text}><textarea {...box("text")} rows={3} maxLength={TEXT_MAX} value={part.text} onChange={put("text")} /></BuilderBox>;
  return (
    <>
      <BuilderBox id={`${id}-label`} label="Name" bad={bad.label}><input {...box("label")} maxLength={LABEL_MAX} value={part.label} onChange={put("label")} /></BuilderBox>
      {part.type === "checklist" && <BuilderBox id={`${id}-items`} label="Things to tick, one on each line" bad={bad.items}><textarea {...box("items")} rows={5} value={part.lines} onChange={put("lines")} /></BuilderBox>}
      {part.type === "link" && (
        <BuilderBox id={`${id}-to`} label="Screen it opens" bad={bad.to}>
          <select {...box("to")} value={part.to} onChange={put("to")}><option value="">Pick a screen</option>{MADE_LINKS.map((l) => <option key={l.href} value={l.href}>{l.label}</option>)}</select>
        </BuilderBox>
      )}
      {part.type === "total" && (
        <>
          <BuilderBox id={`${id}-how`} label="What it does"><select {...box("how")} value={part.how} onChange={put("how")}>{TOTAL_WAYS.map((h) => <option key={h} value={h}>{TOTAL_WORDS[h]}</option>)}</select></BuilderBox>
          {part.how !== "count" && (
            <BuilderBox id={`${id}-of`} label="Which box" bad={bad.of}>
              <select {...box("of")} value={part.of} onChange={put("of")}><option value="">Pick a number or money box</option>{numbers.map((n) => <option key={n.id} value={n.id}>{n.label || "A box with no name yet"}</option>)}</select>
            </BuilderBox>
          )}
        </>
      )}
      {part.type === "field" && (
        <>
          <BuilderBox id={`${id}-kind`} label="What goes in it"><select {...box("kind")} value={part.kind} onChange={put("kind")}>{FIELD_KINDS.map((k) => <option key={k} value={k}>{FIELD_KIND_WORDS[k]}</option>)}</select></BuilderBox>
          {part.kind === "choice" && <BuilderBox id={`${id}-options`} label="Choices, one on each line" bad={bad.options}><textarea {...box("options")} rows={4} value={part.lines} onChange={put("lines")} /></BuilderBox>}
          {part.kind === "number" && <BuilderBox id={`${id}-unit`} label="Counted in, such as bales or minutes (optional)" bad={bad.unit}><input {...box("unit")} maxLength={UNIT_MAX} value={part.unit} onChange={put("unit")} /></BuilderBox>}
          <BuilderBox id={`${id}-hint`} label="A hint under the name (optional)" bad={bad.hint}><input {...box("hint")} maxLength={HINT_MAX} value={part.hint} onChange={put("hint")} /></BuilderBox>
          <label className="flex min-h-12 cursor-pointer items-center gap-3"><input type="checkbox" className="h-6 w-6 shrink-0" checked={part.required} onChange={(e) => onChange({ required: e.target.checked })} />Must be filled in</label>
        </>
      )}
    </>
  );
}
