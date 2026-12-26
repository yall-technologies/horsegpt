"use client";
import { useId } from "react";
import { ReasonForm } from "./reason-form";
import { addBookAction } from "../services/add-book-action";

const FIELDS = [
  { key: "url", label: "Address of the PDF", type: "url", hint: "The association's own page, not a copy.", wide: true, required: true },
  { key: "title", label: "Name of the book", type: "text", hint: "With its year, like WPRA Rule Book 2027.", wide: true, required: true },
  { key: "organization", label: "Association, short", type: "text", hint: "Like WPRA. The chat uses it to pick the right book.", wide: false, required: true },
  { key: "publisher", label: "Association, full name", type: "text", hint: "", wide: false, required: true },
  { key: "year", label: "Year", type: "text", hint: "", wide: false, required: false },
] as const;

/** Add a rulebook from its web address, or put a new edition in place of the one held. */
export function BookForm({ held }: { held: { id: string; title: string }[] }) {
  const id = useId();
  return (
    <details className="mb-4 rounded-[12px] border border-line p-4">
      <summary className="min-h-11 cursor-pointer content-center font-semibold">Add a rulebook</summary>
      <div className="mt-3">
        <ReasonForm action={addBookAction} hidden={{}} idPrefix={id} rows={1} buttons={[{ value: "add", label: "Read and add", variant: "primary" }]}>
          <div className="grid items-start gap-3 sm:grid-cols-2">
            {FIELDS.map((f) => (
              <div key={f.key} className={f.wide ? "field sm:col-span-2" : "field"}><label htmlFor={`${id}-${f.key}`}>{f.label}</label>
                <input id={`${id}-${f.key}`} name={f.key} className="input" type={f.type} required={f.required}
                  inputMode={f.key === "year" ? "numeric" : undefined} aria-describedby={f.hint ? `${id}-${f.key}-hint` : undefined} />
                {f.hint && <span id={`${id}-${f.key}-hint`} className="hint">{f.hint}</span>}</div>
            ))}
            {held.length > 0 && (
              <div className="field"><label htmlFor={`${id}-replaces`}>Takes the place of</label>
                <select id={`${id}-replaces`} name="replaces" className="input" defaultValue="">
                  <option value="">Nothing, it&apos;s a new book</option>
                  {held.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}
                </select></div>
            )}
          </div>
        </ReasonForm>
      </div>
    </details>
  );
}
