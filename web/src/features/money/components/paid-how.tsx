"use client";
import { useId } from "react";
import { Field, Select } from "@/components/care/fields";
import { PAID_HOW, PAID_HOW_KEYS } from "../domain/line";

export function PaidHowField({ value = "" }: { value?: string }) {
  const id = useId();
  return (
    <Field label="How it was paid" htmlFor={id} hint="Optional">
      <Select id={id} name="paid_how" defaultValue={value} aria-describedby={`${id}-hint`}>
        <option value="">Not said</option>
        {PAID_HOW_KEYS.map((k) => <option key={k} value={k}>{PAID_HOW[k]}</option>)}
      </Select>
    </Field>
  );
}
