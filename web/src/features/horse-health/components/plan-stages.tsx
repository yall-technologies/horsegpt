"use client";
import { useId } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { DOSES_MAX, EVERY_MAX } from "../domain/stages";

export type StageBoxes = { dose: string; doses: string; every: string };

/** The later steps of a course: a taper, or a lower dose after the first days. The first step is the plan's own boxes. */
export function PlanStages({ stages, unit, most, onChange }: { stages: StageBoxes[]; unit: string; most: number; onChange: (s: StageBoxes[]) => void }) {
  const id = useId();
  const set = (i: number, k: keyof StageBoxes, value: string) => onChange(stages.map((s, n) => (n === i ? { ...s, [k]: value } : s)));
  return (
    <fieldset className="grid gap-3 rounded-[12px] border border-line p-3">
      <legend className="px-1 font-semibold">Does the amount change partway?</legend>
      {stages.length === 0 && <p className="text-[15px] text-muted">For a taper or a bigger start. Each step begins when the one before it ends.</p>}
      {stages.map((s, i) => {
        const n = i + 2, box = (k: keyof StageBoxes) => ({ id: `${id}-${i}-${k}`, name: k, value: s[k], onChange: (e: { target: { value: string } }) => set(i, k, e.target.value) });
        return (
          <div key={n} role="group" aria-label={`Step ${n}`} className="grid gap-3 border-t border-line pt-3 first-of-type:border-t-0">
            <div className="flex items-center gap-3"><p className="flex-1 font-semibold">Step {n}</p>
              <Button variant="ghost" size="sm" onClick={() => onChange(stages.filter((_, x) => x !== i))}>Take out<span className="sr-only"> step {n}</span></Button></div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={`Then give${unit ? ` (${unit})` : ""}`} htmlFor={`${id}-${i}-dose`}><TextInput {...box("dose")} inputMode="decimal" autoComplete="off" /></Field>
              <Field label="How many doses" htmlFor={`${id}-${i}-doses`}><TextInput {...box("doses")} type="number" min={1} max={DOSES_MAX} required /></Field>
              <Field label="Hours between" htmlFor={`${id}-${i}-every`}><TextInput {...box("every")} type="number" min={1} max={EVERY_MAX} required /></Field>
            </div>
          </div>
        );
      })}
      {stages.length + 1 < most && <div><Button size="sm" icon="plus" onClick={() => onChange([...stages, stages.at(-1) ?? { dose: "", doses: "1", every: "24" }])}>Add a step</Button></div>}
    </fieldset>
  );
}
