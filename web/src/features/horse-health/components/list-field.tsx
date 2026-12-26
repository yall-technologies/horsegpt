"use client";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import type { ListField } from "../domain/list-fields";

const TICK = "flex min-h-12 cursor-pointer items-center gap-2 rounded-[10px] border border-line px-3 text-[16px] has-[:checked]:border-teal has-[:checked]:bg-teal-soft";
const shown = (v: unknown) => (Array.isArray(v) ? v.join(", ") : v == null ? "" : String(v));

/** One box on a health list line, whatever kind it is. */
export function ListFieldBox({ field, value, id }: { field: ListField; value: unknown; id: string }) {
  const name = `d_${field.key}`, box = { id, name, defaultValue: shown(value), "aria-describedby": field.hint ? `${id}-hint` : undefined };
  if (field.type === "yes") return <label className={`${TICK} self-end`}><input type="checkbox" name={name} value="1" defaultChecked={value === true} className="h-5 w-5 accent-[#095751]" />{field.label}</label>;
  if (field.type === "ticks") {
    const on = Array.isArray(value) ? value : [];
    return (
      <fieldset className="sm:col-span-2"><legend className="mb-1 font-semibold">{field.label}</legend>
        <div className="flex flex-wrap gap-2">{field.choices.map(([k, label]) => <label key={k} className={TICK}><input type="checkbox" name={name} value={k} defaultChecked={on.includes(k)} className="h-5 w-5 accent-[#095751]" />{label}</label>)}</div>
      </fieldset>
    );
  }
  const wide = field.type === "long" || field.type === "words";
  return (
    <Field label={field.label} htmlFor={id} hint={field.hint} className={wide ? "sm:col-span-2" : undefined}>
      {field.type === "pick" ? <Select {...box}>{field.choices.map(([k, label]) => <option key={k} value={k}>{label}</option>)}</Select>
        : wide ? <TextArea {...box} rows={2} required={field.required} />
        : <TextInput {...box} required={field.required} autoComplete="off" {...(field.type === "number" ? { type: "number", min: field.min, max: field.max, step: field.step ?? 1 } : {})} />}
    </Field>
  );
}
