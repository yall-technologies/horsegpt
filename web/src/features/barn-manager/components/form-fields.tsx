"use client";
import { useId } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { DAY_NAMES } from "@/lib/barn-shared";
import { cx } from "@core/ui/cx";
import type { FieldSpec, Option, Options, Values } from "../domain/spec";
import { FilesField } from "./files-field";
import { SpotField } from "./spot-field";

const HM = "07:30".length;
const LONG_ROWS = 3;
const CENTS = 100;
const TICK = "inline-flex min-h-12 cursor-pointer items-center gap-2.5 rounded-[12px] border-[1.5px] border-line px-3.5 has-[:checked]:border-teal has-[:checked]:bg-teal-soft";
const BOX = "h-5 w-5 shrink-0 accent-[var(--teal)]";

type Props = { field: FieldSpec; value: unknown; options: readonly Option[]; barn: string };
const text = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const picked = (v: unknown): readonly string[] => (Array.isArray(v) ? v.map(String) : []);
const EVERY_DAY = DAY_NAMES.map((_, i) => i);

/** A group of boxes to tick: days of the week, or any number of names. */
function Ticks({ field, value, options }: Props) {
  const on = picked(value ?? (field.kind === "days" ? EVERY_DAY : []));
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1.5 font-semibold">{field.label}</legend>
      {options.length === 0 && <p className="text-muted">There is nothing to pick yet.</p>}
      <div className="flex flex-wrap gap-2">
        {options.map((o) => <label key={o.value} className={TICK}><input type="checkbox" name={field.key} value={o.value} defaultChecked={on.includes(o.value)} className={BOX} />{o.label}</label>)}
      </div>
      {field.hint && <p className="hint">{field.hint}</p>}
    </fieldset>
  );
}

function Check({ field, value }: Props) {
  return (
    <div>
      <label className={cx(TICK, "w-full")}><input type="checkbox" name={field.key} defaultChecked={value === true} className={BOX} />{field.label}</label>
      {field.hint && <p className="hint mt-1">{field.hint}</p>}
    </div>
  );
}

const TYPES = { date: "date", time: "time", when: "datetime-local" } as const;
const isTyped = (k: string): k is keyof typeof TYPES => Object.hasOwn(TYPES, k);
const shown = (field: FieldSpec, value: unknown) => (field.kind === "money" && value !== null && value !== undefined ? String(Number(value) / CENTS) : field.kind === "time" ? text(value).slice(0, HM) : text(value));

function Box({ field, value, options, id }: Props & { id: string }) {
  const same = { id, name: field.key, required: field.required, "aria-describedby": field.hint ? `${id}-hint` : undefined };
  if (field.kind === "choice") {
    return (
      <Select {...same} defaultValue={text(value)}>
        {field.none !== undefined ? <option value="">{field.none}</option> : field.required && !field.fixed && <option value="">Pick one</option>}
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </Select>
    );
  }
  if (field.kind === "long") return <TextArea {...same} rows={LONG_ROWS} maxLength={field.max} defaultValue={text(value)} placeholder={field.ex} />;
  if (isTyped(field.kind)) return <TextInput {...same} type={TYPES[field.kind]} defaultValue={shown(field, value)} />;
  const number = field.kind === "number" || field.kind === "whole" || field.kind === "money";
  return (
    <TextInput {...same} type={field.kind === "pin" ? "password" : "text"} autoComplete="off" placeholder={field.ex} defaultValue={shown(field, value)}
      inputMode={field.kind === "whole" || field.kind === "pin" ? "numeric" : number ? "decimal" : undefined} maxLength={number ? undefined : field.max} />
  );
}

const DAYS: readonly Option[] = DAY_NAMES.map((label, i) => ({ value: String(i), label }));

function One(p: Props) {
  const id = useId();
  const { kind } = p.field;
  if (kind === "check") return <Check {...p} />;
  if (kind === "days" || kind === "many") return <Ticks {...p} options={kind === "days" ? DAYS : p.options} />;
  if (kind === "photos" || kind === "file") return <FilesField name={p.field.key} label={p.field.label} hint={p.field.hint} barn={p.barn} many={kind === "photos"} had={kind === "photos" ? picked(p.value) : p.value ? [text(p.value)] : []} />;
  return <Field label={p.field.label} hint={p.field.hint} htmlFor={id}><Box {...p} id={id} /></Field>;
}

/** Every box of a form, two side by side where both are short. */
export function FormFields({ fields, values, options, barn }: { fields: readonly FieldSpec[]; values: Values; options: Options; barn: string }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-4">
      {fields.map((f) => (
        <div key={f.key} className={cx("min-w-0", f.half ? "col-span-2 min-[420px]:col-span-1" : "col-span-2")}>
          {f.kind === "spot" ? <SpotField label={f.label} hint={f.hint} lat={text(values.lat)} lng={text(values.lng)} />
            : <One field={f} value={values[f.key] ?? f.starts} options={f.fixed ?? (f.from ? options[f.from] ?? [] : [])} barn={barn} />}
        </div>
      ))}
    </div>
  );
}
