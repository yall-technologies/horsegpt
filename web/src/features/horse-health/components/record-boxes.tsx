"use client";
import { useState } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { fieldSpec, type CareField } from "@/lib/care-fields";
import type { CareKind } from "@/lib/care-kinds";
import type { BodySpot } from "../domain/lists";
import { BOX_LETTERS, NOTE_LETTERS, type Boxes } from "../domain/read-boxes";
import { BodyPicker } from "./body-map";

const SHOWN_FIRST = 3;

function Box({ field, kind, id, value = "" }: { field: CareField; kind?: string; id: string; value?: string }) {
  const spec = fieldSpec(field, kind), choices = spec.choices ?? [];
  const known = choices.find((c) => c.value.toLowerCase() === value.toLowerCase())?.value;
  const common = { id: `${id}-${field}`, name: field, required: spec.required, defaultValue: known ?? value, "aria-describedby": spec.hint ? `${id}-${field}-hint` : undefined };
  return (
    <Field label={spec.label} hint={spec.hint} htmlFor={common.id}>
      {spec.type === "choice" ? (
        <Select {...common}><option value="" disabled={spec.required}>{spec.required ? "Pick one" : "Not written down"}</option>{value && !known && <option value={value}>{value}</option>}{choices.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</Select>
      ) : <TextInput {...common} type={spec.type === "date" ? "date" : "text"} maxLength={BOX_LETTERS} autoComplete="off" />}
    </Field>
  );
}

/** The boxes one kind of record shows: the first few up front, the rest one tap away. */
export function RecordBoxes({ kind, spots, id, values = {}, skip = [] }: { kind: CareKind | null; spots: BodySpot[]; id: string; values?: Boxes; skip?: CareField[] }) {
  const [picked, setPicked] = useState<string[]>(values.spots ?? []);
  const fields = (kind?.fields ?? []).filter((f) => f !== "findings" && !skip.includes(f));
  const boxes = fields.filter((f): f is Exclude<CareField, "spots"> => f !== "spots");
  const first = boxes.slice(0, SHOWN_FIRST), more = boxes.slice(SHOWN_FIRST);
  return (
    <>
      {fields.includes("spots") && spots.length > 0 && <div className="md:col-span-2"><BodyPicker spots={spots} picked={picked} onChange={setPicked} name="spots" /></div>}
      {first.map((f) => <Box key={f} field={f} kind={kind?.key} id={id} value={values[f]} />)}
      {more.length > 0 && (
        <details className="rounded-[12px] border border-line md:col-span-2" open={more.some((f) => values[f])}>
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-semibold">More to write down</summary>
          <div className="grid gap-4 p-4 pt-2 md:grid-cols-2">{more.map((f) => <Box key={f} field={f} kind={kind?.key} id={id} value={values[f]} />)}</div>
        </details>
      )}
    </>
  );
}

export function NotesBox({ id, value }: { id: string; value?: string }) {
  const spec = fieldSpec("findings");
  return (
    <Field label={spec.label} hint={spec.hint} htmlFor={`${id}-findings`}>
      <TextArea id={`${id}-findings`} name="findings" maxLength={NOTE_LETTERS} defaultValue={value ?? ""} aria-describedby={`${id}-findings-hint`} />
    </Field>
  );
}

/** "Keep this one to myself": hides one record from everybody but its writer and the horse's owner. */
export function OnlyMeBox({ on }: { on?: boolean }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-[12px] border border-line px-4 py-2 has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
      <input type="checkbox" name="only_me" value="1" defaultChecked={on} className="h-6 w-6 shrink-0 accent-[#095751]" />
      <span><span className="font-semibold">Keep this one to myself</span><span className="block text-[15px] text-muted">Only the horse&apos;s owner and whoever wrote it can see it. If the horse is sold, the new owner sees it too.</span></span>
    </label>
  );
}
