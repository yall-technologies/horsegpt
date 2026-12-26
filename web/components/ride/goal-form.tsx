"use client";
import { useActionState, useId, useState } from "react";
import type { FormResult } from "@/app/(app)/ride/actions";
import { addGoalAction } from "@/app/(app)/ride/actions-plans";
import { Field, FormNote, Select, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { GOAL_KINDS, type Units } from "@/lib/ride-core";
import { HorseOptions } from "@/components/horses/horse-options";

export function GoalForm({ horses, units }: { horses: { id: string; name: string }[]; units: Units }) {
  const [round, setRound] = useState(0);
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, fd) => {
    let r: FormResult;
    try { r = await addGoalAction(prev, fd); } catch { r = { ok: false, message: "No signal. Nothing was saved: try again." }; }
    if (r?.ok) setRound((n) => n + 1);
    return r;
  }, null);
  const [kind, setKind] = useState<string>("rides_per_week");
  const id = useId();
  const targetLabel = kind === "rides_per_week" ? "Rides a week" : kind === "minutes_per_week" ? "Minutes a week"
    : kind === "run_time" ? "Run time to beat (seconds)" : kind === "distance_month" ? `Distance a month (${units === "metric" ? "km" : "miles"})` : "";
  return (
    <form action={action} className="grid gap-4" key={round}>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Kind of goal" htmlFor={`${id}-kind`}>
          <Select id={`${id}-kind`} name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            {GOAL_KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </Select>
        </Field>
        {kind !== "custom" && (
          <Field label={targetLabel} htmlFor={`${id}-target`}>
            <TextInput id={`${id}-target`} name="target" inputMode="decimal" required maxLength={12} autoComplete="off" />
          </Field>
        )}
        <Field label={kind === "custom" ? "Your goal" : "Name it (optional)"} htmlFor={`${id}-title`}
          hint={kind === "custom" ? "For example: canter a full pattern without breaking." : "We'll name it for you if you leave this empty."}>
          <TextInput id={`${id}-title`} name="title" maxLength={120} required={kind === "custom"} aria-describedby={`${id}-title-hint`} autoComplete="off" />
        </Field>
        <Field label="Horse (optional)" htmlFor={`${id}-horse`}>
          <Select id={`${id}-horse`} name="horse" defaultValue="">
            <option value="">Any horse</option>
            <HorseOptions horses={horses} />
          </Select>
        </Field>
        <Field label="Finish by (optional)" htmlFor={`${id}-ends`}>
          <TextInput id={`${id}-ends`} name="ends" type="date" />
        </Field>
      </div>
      <div><Button type="submit" variant="primary" icon="check" disabled={pending}>{pending ? "Saving…" : "Set goal"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}
