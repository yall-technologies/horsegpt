"use client";
import { useId } from "react";
import { US_STATES } from "@core/config/states";
import { Field, Select } from "@/components/care/fields";

export function StateField({ label, value, className }: { label: string; value?: string | null; className?: string }) {
  const id = useId();
  return (
    <Field label={label} htmlFor={id} className={className}>
      <Select id={id} name="state" defaultValue={value ?? ""}><option value="">Not set</option>{US_STATES.map(([code, name]) => <option key={code} value={code}>{name}</option>)}</Select>
    </Field>
  );
}
