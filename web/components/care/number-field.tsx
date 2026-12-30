"use client";
import type { ReactNode } from "react";
import { numberProblem, type NumberRange } from "@/lib/read-number";
import { Field, TextInput } from "./fields";

/** A box for a typed number. It keeps exactly what was typed (a type="number" box doesn't) and says under the box when the number isn't clear. */
export function NumberField({ id, label, value, set, range, hint, placeholder }: {
  id: string; label: string; value: string; set: (v: string) => void; range: NumberRange; hint?: ReactNode; placeholder?: string;
}) {
  const problem = numberProblem(value, range);
  return (
    <Field label={label} htmlFor={id} hint={hint}>
      <TextInput id={id} inputMode="decimal" autoComplete="off" maxLength={14} value={value} onChange={(e) => set(e.target.value)} placeholder={placeholder}
        aria-invalid={problem ? true : undefined} aria-describedby={[hint ? `${id}-hint` : "", problem ? `${id}-problem` : ""].filter(Boolean).join(" ") || undefined} />
      {problem && <p id={`${id}-problem`} role="alert" className="text-[15px] font-semibold text-error">{problem}</p>}
    </Field>
  );
}
