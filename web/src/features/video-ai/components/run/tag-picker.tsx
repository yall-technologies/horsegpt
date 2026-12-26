"use client";
import { useId, useState } from "react";
import { Button } from "@core/ui/button";
import { cx } from "@core/ui/cx";
import { TextInput } from "@/components/care/fields";

const TAG_LETTERS = 30;

/** Tags as on and off chips, plus one of your own. */
export function TagPicker({ choices, value, max, onChange }: { choices: string[]; value: string[]; max: number; onChange: (v: string[]) => void }) {
  const id = useId();
  const [own, setOwn] = useState("");
  const full = value.length >= max;
  const all = [...new Set([...choices, ...value])];
  function add() {
    const t = own.trim();
    if (!t || full) return;
    if (!value.includes(t)) onChange([...value, t]);
    setOwn("");
  }
  return (
    <fieldset className="grid gap-2">
      <legend className="font-semibold">Tags (up to {max})</legend>
      <div className="flex flex-wrap gap-2">
        {all.map((t) => {
          const on = value.includes(t);
          return (
            <button key={t} type="button" aria-pressed={on} disabled={!on && full} onClick={() => onChange(on ? value.filter((v) => v !== t) : [...value, t])}
              className={cx("min-h-11 rounded-[12px] border px-3 font-semibold disabled:opacity-55", on ? "border-teal bg-teal-soft" : "border-line bg-card")}>
              {t}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label htmlFor={id} className="grid gap-1 text-[15px]">
          Your own tag
          <TextInput id={id} value={own} maxLength={TAG_LETTERS} onChange={(e) => setOwn(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
        </label>
        <Button size="sm" onClick={add} disabled={full || !own.trim()}>Add tag</Button>
      </div>
    </fieldset>
  );
}
