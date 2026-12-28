"use client";
import { useId, useState } from "react";
import { Button } from "@core/ui/button";
import { Field, FormNote, TextArea, TextInput } from "@/components/care/fields";
import { sessionSaveAction } from "../../actions/session-save";
import type { FormResult } from "../../data/action-shared";
import type { SessionStep } from "../../domain/ride-lists";
import { MAX_STEPS, moveStep, totalMinutes } from "../../domain/sessions";
import { useRideAction } from "../plans/use-ride-action";
import { StepRow, type DraftStep } from "./step-row";

export type OwnSession = { id: string; name: string; about: string; steps: SessionStep[]; shared: boolean };
const FIRST_STEP: DraftStep = { gait: "walk", minutes: "5" };
// Each row keeps its own number so a moved row keeps its fields.
type Row = DraftStep & { row: number };

/** Build a timed session, or change one of yours. */
export function SessionBuilder({ old }: { old?: OwnSession }) {
  const id = useId();
  const start = (): Row[] => (old?.steps.length ? old.steps.map((s, row) => ({ gait: s.gait, minutes: String(s.minutes), row })) : [{ ...FIRST_STEP, row: 0 }]);
  const [steps, setSteps] = useState<Row[]>(start);
  const [round, setRound] = useState(0);
  const [result, action, pending] = useRideAction(async (prev: FormResult, fd: FormData) => {
    const r = await sessionSaveAction(prev, fd);
    if (r?.ok && !old) { setSteps(start()); setRound((n) => n + 1); }
    return r;
  });
  const total = totalMinutes(steps.map((s) => ({ minutes: Number(s.minutes) })));
  return (
    <form action={action} className="grid gap-3">
      {old && <input type="hidden" name="id" value={old.id} />}
      <input type="hidden" name="steps" value={JSON.stringify(steps.map((s) => ({ gait: s.gait, minutes: Number(s.minutes) })))} />
      <div key={round} className="grid gap-3">
        {!old && (
          <Field label="Session name" htmlFor={`${id}-name`}>
            <TextInput id={`${id}-name`} name="name" required maxLength={80} autoComplete="off" />
          </Field>
        )}
        <Field label="What it's for (optional)" htmlFor={`${id}-about`}>
          <TextArea id={`${id}-about`} name="about" maxLength={500} defaultValue={old?.about} />
        </Field>
        <label className="flex min-h-12 items-center gap-2"><input type="checkbox" name="share" defaultChecked={old?.shared} className="h-5 w-5" /> Let other riders use it</label>
      </div>
      <ol className="grid gap-2" aria-label="Steps">
        {steps.map((s, i) => (
          <StepRow key={s.row} n={i + 1} step={s} last={i === steps.length - 1}
            change={(next) => setSteps((xs) => xs.map((x, j) => (j === i ? { ...next, row: x.row } : x)))}
            move={(by) => setSteps((xs) => moveStep(xs, i, by))}
            remove={() => setSteps((xs) => xs.filter((_, j) => j !== i))} />
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="secondary" icon="plus" disabled={steps.length >= MAX_STEPS}
          onClick={() => setSteps((xs) => [...xs, { ...FIRST_STEP, row: Math.max(-1, ...xs.map((x) => x.row)) + 1 }])}>Add a step</Button>
        <p aria-live="polite" className="text-muted">{total} minutes in all</p>
      </div>
      <Button type="submit" variant="primary" icon="check" disabled={pending || !steps.length} className="justify-self-start">{pending ? "Saving…" : old ? "Save changes" : "Save session"}</Button>
      <FormNote result={result} />
    </form>
  );
}
