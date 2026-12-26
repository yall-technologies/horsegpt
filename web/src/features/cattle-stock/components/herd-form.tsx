"use client";
import { useId } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { saveHerdAction } from "../actions/save-herd";
import { TEXT } from "../config/limits";
import type { Herd, StockBarn } from "../domain/types";
import { StockForm } from "./stock-form";

/** Add a herd, or change one. Where it is can only be typed when it is new: after that, Move them keeps the history. */
export function HerdForm({ herd, uses, barns }: { herd?: Herd; uses: string[]; barns: StockBarn[] }) {
  const id = useId();
  const words = herd?.used_for && !uses.includes(herd.used_for) ? [herd.used_for, ...uses] : uses;
  const open = barns.filter((b) => b.edit || b.mine || b.id === herd?.barn_id);
  const otherBarn = herd?.barn_id && !open.some((b) => b.id === herd.barn_id) ? herd.barn_id : null;
  return (
    <StockForm action={saveHerdAction} submit={herd ? "Save changes" : "Add herd"} icon={herd ? "check" : "plus"} hidden={herd ? { id: herd.id } : undefined}>
      <div key={herd ? JSON.stringify(herd) : "new"} className="grid gap-3 md:grid-cols-2">
        <Field label="Name" htmlFor={`${id}-name`}><TextInput id={`${id}-name`} name="name" required maxLength={TEXT.name} defaultValue={herd?.name} placeholder="Practice steers" autoComplete="off" /></Field>
        <Field label="Used for" htmlFor={`${id}-use`}>
          <Select id={`${id}-use`} name="used_for" defaultValue={herd?.used_for ?? ""}><option value="">Not set</option>{words.map((w) => <option key={w} value={w}>{w}</option>)}</Select>
        </Field>
        {!herd && <Field label="Where they are" htmlFor={`${id}-place`}><TextInput id={`${id}-place`} name="place" maxLength={TEXT.place} placeholder="North pasture" autoComplete="off" /></Field>}
        <Field label="Just a count" htmlFor={`${id}-head`} hint="For a herd you don't list one by one">
          <TextInput id={`${id}-head`} name="head_only" inputMode="numeric" defaultValue={herd?.head_only ?? ""} aria-describedby={`${id}-head-hint`} />
        </Field>
        <Field label="Target weight (lb)" htmlFor={`${id}-target`}><TextInput id={`${id}-target`} name="target" inputMode="numeric" defaultValue={herd?.target_weight_lb ?? ""} /></Field>
        {(open.length > 0 || otherBarn) && (
          <Field label="Barn" htmlFor={`${id}-barn`}>
            <Select id={`${id}-barn`} name="barn" defaultValue={herd?.barn_id ?? ""}>
              <option value="">No barn</option>{open.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}{otherBarn && <option value={otherBarn}>The barn it is at now</option>}
            </Select>
          </Field>
        )}
      </div>
      <Field label="Notes" htmlFor={`${id}-notes`}><TextArea id={`${id}-notes`} name="notes" maxLength={TEXT.body} defaultValue={herd?.notes ?? ""} /></Field>
      {herd && <label className="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" name="archived" defaultChecked={Boolean(herd.archived_at)} className="h-6 w-6 accent-teal" />Closed</label>}
    </StockForm>
  );
}
