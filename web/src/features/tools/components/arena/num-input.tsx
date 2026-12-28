"use client";
import { useState } from "react";
import { TextInput } from "@/components/care/fields";

type Props = { id: string; value: number; onChange: (v: number) => void; onDone?: () => void; min: number; max: number; step?: number };

/** A number box that only passes on numbers inside its limits, and lets you clear it while typing. */
export function NumInput({ id, value, onChange, onDone, min, max, step = 1 }: Props) {
  const [text, setText] = useState(String(value));
  const [last, setLast] = useState(value);
  if (value !== last) { setLast(value); setText(String(value)); }
  return (
    <TextInput id={id} type="number" inputMode="decimal" min={min} max={max} step={step} value={text}
      onBlur={() => { setText(String(value)); onDone?.(); }}
      onChange={(e) => {
        setText(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value !== "" && Number.isFinite(n) && n >= min && n <= max) { setLast(n); onChange(n); }
      }} />
  );
}
