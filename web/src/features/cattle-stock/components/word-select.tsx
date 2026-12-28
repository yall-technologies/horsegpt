"use client";
import { useId, useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { OTHER } from "../domain/words";

/** A list of words with Other at the end: picking Other opens a box to type it. Posts `name`, or `name_typed` for a typed word. */
export function WordSelect({ label, name, words, value, empty, hint, required }: { label: string; name: string; words: string[]; value?: string | null; empty?: string; hint?: string; required?: boolean }) {
  const id = useId();
  const known = !value || words.includes(value);
  const [pick, setPick] = useState(known ? value ?? (empty === undefined ? words[0] ?? "" : "") : OTHER);
  const list = words.includes(OTHER) ? words : [...words, OTHER];
  return (
    <>
      <Field label={label} htmlFor={id} hint={hint}>
        <Select id={id} name={name} value={pick} onChange={(e) => setPick(e.target.value)} required={required} aria-describedby={hint ? `${id}-hint` : undefined}>
          {empty !== undefined && <option value="">{empty}</option>}{list.map((w) => <option key={w} value={w}>{w}</option>)}
        </Select>
      </Field>
      {pick === OTHER && <Field label="Type it in" htmlFor={`${id}-o`}><TextInput id={`${id}-o`} name={`${name}_typed`} maxLength={60} defaultValue={known ? "" : value ?? ""} autoComplete="off" /></Field>}
    </>
  );
}
