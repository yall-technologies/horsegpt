"use client";
import { useId } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui";
import { MOST, clampEl, elName, type ArenaEl, type Layout } from "../../domain/arena";
import { NumInput } from "./num-input";
import type { Change } from "./use-layout-history";

const TENTH = 0.1;
const TURN = { min: 0, max: 359 };
type Props = { layout: Layout; item: ArenaEl; change: Change; endStep: () => void; onRemove: (id: string) => void };

export function SelectedItem({ layout: l, item, change, endStep, onRemove }: Props) {
  const uid = useId();
  const u = l.unit;
  const set = (key: string, patch: Partial<ArenaEl>) =>
    change((x) => ({ ...x, elements: x.elements.map((e) => (e.id === item.id ? clampEl({ ...e, ...patch }, x) : e)) }), `${key}-${item.id}`);
  const letter = item.type === "letter";
  return (
    <section aria-label="Selected item" className="grid gap-3 rounded-[16px] border border-teal bg-teal-soft p-4">
      <h2 className="text-[17px]">{elName(l.elements, item.id)}</h2>
      <div className="grid grid-cols-3 gap-2">
        <Field label={`Across (${u})`} htmlFor={`${uid}-x`}><NumInput key={item.id} id={`${uid}-x`} value={item.x} min={0} max={l.width} step={TENTH} onDone={endStep} onChange={(v) => set("x", { x: v })} /></Field>
        <Field label={`Down (${u})`} htmlFor={`${uid}-y`}><NumInput key={item.id} id={`${uid}-y`} value={item.y} min={0} max={l.length} step={TENTH} onDone={endStep} onChange={(v) => set("y", { y: v })} /></Field>
        <Field label="Turn (°)" htmlFor={`${uid}-r`}><NumInput key={item.id} id={`${uid}-r`} value={item.rot} {...TURN} onDone={endStep} onChange={(v) => set("rot", { rot: v })} /></Field>
      </div>
      {item.type !== "start" && (
        <Field label={letter ? "Letter shown" : "Label (optional)"} htmlFor={`${uid}-label`} hint={letter ? "For example A or X" : "Replaces the number, for example 4a"}>
          <TextInput id={`${uid}-label`} maxLength={MOST.label} value={item.label ?? ""} onBlur={endStep} onChange={(e) => set("label", { label: e.target.value || undefined })} />
        </Field>
      )}
      <Button size="sm" variant="danger" icon="trash" onClick={() => onRemove(item.id)} className="justify-self-start">Remove</Button>
    </section>
  );
}
