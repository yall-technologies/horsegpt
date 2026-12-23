"use client";
import { useState } from "react";
import { Field } from "@core/ui/field";

const CENTS_PER_DOLLAR = 100;
const MS_PER_SECOND = 1000;
const SCALE = { dollars: CENTS_PER_DOLLAR, seconds: MS_PER_SECOND } as const;

// People type dollars or seconds; the form sends whole cents or milliseconds under `name`.
export function UnitField({ name, label, unit, hint, required = false }: {
  name: string; label: string; unit: keyof typeof SCALE; hint?: string; required?: boolean;
}) {
  const [text, setText] = useState("");
  const value = Number(text.replace(/[$,\s]/g, ""));
  const whole = text.trim() === "" ? "" : Number.isFinite(value) ? String(Math.round(value * SCALE[unit])) : "invalid";
  return (
    <Field label={label} hint={hint}>
      <input className="input num" inputMode="decimal" autoComplete="off" value={text} required={required}
        placeholder={unit === "dollars" ? "$0.00" : "0.000"} onChange={(e) => setText(e.target.value)} />
      <input type="hidden" name={name} value={whole} />
    </Field>
  );
}
