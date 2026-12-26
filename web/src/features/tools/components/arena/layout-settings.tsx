"use client";
import { useId } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { MOST, SIDE_LIMITS, STRIDE_LIMITS, clampEl, convertLayout, type Layout, type LengthUnit } from "../../domain/arena";
import { NumInput } from "./num-input";
import type { Change } from "./use-layout-history";

const TENTH = 0.1;
type Props = { layout: Layout; change: Change; endStep: () => void; showLegs: boolean; onShowLegs: (v: boolean) => void };

export function LayoutSettings({ layout: l, change, endStep, showLegs, onShowLegs }: Props) {
  const uid = useId();
  const u = l.unit;
  const side = (key: "width" | "length", v: number) => change((x) => {
    const next = { ...x, [key]: v };
    return { ...next, elements: x.elements.map((e) => clampEl(e, next)) };
  }, key);
  return (
    <section aria-label="Layout" className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <Field label="Name" htmlFor={`${uid}-name`}>
        <TextInput id={`${uid}-name`} value={l.name} maxLength={MOST.name} onBlur={endStep} onChange={(e) => change((x) => ({ ...x, name: e.target.value }), "name")} />
      </Field>
      <div className="grid grid-cols-3 gap-2">
        <Field label={`Width (${u})`} htmlFor={`${uid}-w`}><NumInput id={`${uid}-w`} value={l.width} {...SIDE_LIMITS} onDone={endStep} onChange={(v) => side("width", v)} /></Field>
        <Field label={`Length (${u})`} htmlFor={`${uid}-l`}><NumInput id={`${uid}-l`} value={l.length} {...SIDE_LIMITS} onDone={endStep} onChange={(v) => side("length", v)} /></Field>
        <Field label={`Stride (${u})`} htmlFor={`${uid}-s`}><NumInput id={`${uid}-s`} value={l.stride} {...STRIDE_LIMITS} step={TENTH} onDone={endStep} onChange={(v) => change((x) => ({ ...x, stride: v }), "stride")} /></Field>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Field label="Units" htmlFor={`${uid}-u`} className="min-w-36 flex-1">
          <Select id={`${uid}-u`} value={u} onChange={(e) => change((x) => convertLayout(x, e.target.value as LengthUnit))}>
            <option value="ft">Feet</option><option value="m">Metres</option>
          </Select>
        </Field>
        <label className="mt-6 inline-flex min-h-12 items-center gap-2 font-semibold">
          <input type="checkbox" checked={showLegs} onChange={(e) => onShowLegs(e.target.checked)} className="h-5 w-5 accent-[#095751]" />Show distances
        </label>
      </div>
    </section>
  );
}
