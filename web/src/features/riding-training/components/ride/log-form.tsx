"use client";
import Link from "next/link";
import { useActionState, useId, useState } from "react";
import { logSessionAction } from "../../actions/log-session";
import { updateLogAction } from "../../actions/update-log";
import type { FormResult } from "../../data/action-shared";
import { Field, FormNote, Select, TextArea, TextInput } from "@/components/care/fields";
import { RideExtras } from "./billing-fields";
import type { LinkRef } from "@features/uploads-documents";
import { Button } from "@core/ui/button";
import { HorseOptions } from "@/components/horses/horse-options";
import { HowPicker } from "./how-picker";
import { DayTypeField } from "./day-type-field";
import { VisibilitySelect } from "./visibility-select";
import type { DayType } from "../../data/log-options";
import type { Visibility } from "../../domain/ride-rules";

export { HowPicker };
export type HorseOption = { id: string; name: string };
type Initial = { id: string; animal_id: string | null; kind: string; on_date: string; minutes: number | null; what: string | null; how_it_went: number | null; notes: string | null; riding_for?: string | null; rate_cents?: number | null; rate_per?: string | null; billable?: boolean; day_type?: string | null; visibility?: Visibility | null };

const NO_SIGNAL: FormResult = { ok: false, message: "No signal, or the server didn't answer. Nothing was saved: try again when you're back online." };

/** Log a session by hand, or change one (when initial is given). */
type Props = { horses: HorseOption[]; today: string; dayTypes: DayType[]; visibility: Visibility; initial?: Initial; defaultHorse?: string; links?: LinkRef[] };
export function LogForm({ horses, today, dayTypes, visibility, initial, defaultHorse, links }: Props) {
  const editing = Boolean(initial);
  const [round, setRound] = useState(0);
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, fd) => {
    let r: FormResult;
    try { r = await (editing ? updateLogAction : logSessionAction)(prev, fd); } catch { r = NO_SIGNAL; }
    if (r?.ok && !editing) setRound((n) => n + 1);
    return r;
  }, null);
  const oldKind = initial && !initial.day_type ? initial.kind : undefined;
  const [picked, setPicked] = useState(oldKind ? `kind:${oldKind}` : initial?.day_type ?? "ride");
  const kind = dayTypes.find((d) => d.key === picked)?.kind ?? (picked.startsWith("kind:") ? oldKind : "workout");
  const id = useId();
  return (
    <form action={action} className="grid gap-4" key={round}>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid gap-4 md:grid-cols-2">
        <DayTypeField id={`${id}-kind`} dayTypes={dayTypes} value={picked} onChange={setPicked} oldKind={oldKind} />
        {kind !== "fitness" ? (
          <Field label="Horse" htmlFor={`${id}-horse`} hint={horses.length ? undefined : "Add a horse on the Horses page to log rides on it."}>
            <Select id={`${id}-horse`} name="horse" key={initial?.animal_id ?? ""} defaultValue={initial ? initial.animal_id ?? "" : defaultHorse ?? horses[0]?.id ?? ""}>
              <HorseOptions horses={horses} />
              <option value="">No horse (or not on my list)</option>
            </Select>
          </Field>
        ) : <p className="self-end text-[15px] text-muted">Rider fitness is just for you, so there&apos;s no horse.</p>}
        <Field label="Date" htmlFor={`${id}-date`}>
          <TextInput id={`${id}-date`} name="date" type="date" required defaultValue={initial?.on_date ?? today} max={today} />
        </Field>
        <Field label="Minutes" htmlFor={`${id}-min`} hint={kind === "rest" ? "Leave empty for a rest day." : "How long the session took."}>
          <TextInput id={`${id}-min`} name="minutes" type="number" inputMode="numeric" min={0} max={1440} step={1} defaultValue={initial?.minutes ?? ""}
            required={kind !== "rest"} aria-describedby={`${id}-min-hint`} />
        </Field>
      </div>
      <Field label="What you worked on" htmlFor={`${id}-what`} hint="For example: transitions, the barrel pattern at a trot, hill work.">
        <TextInput id={`${id}-what`} name="what" maxLength={500} defaultValue={initial?.what ?? ""} aria-describedby={`${id}-what-hint`} autoComplete="off" />
      </Field>
      <HowPicker defaultValue={initial?.how_it_went} />
      {kind !== "fitness" && kind !== "rest" && <RideExtras initial={initial} links={links} />}
      <Field label="Notes (optional)" htmlFor={`${id}-notes`}>
        <TextArea id={`${id}-notes`} name="notes" maxLength={4000} defaultValue={initial?.notes ?? ""} />
      </Field>
      <VisibilitySelect id={`${id}-seen`} current={initial ? initial.visibility ?? null : visibility} />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" icon="check" disabled={pending}>{pending ? "Saving…" : editing ? "Save changes" : "Save session"}</Button>
      </div>
      <FormNote result={result} />
      {result?.ok && result.id && !editing && <p><Link href={`/ride/${result.id}`}>See the session</Link> or <Link href="/ride">go back to Riding</Link>.</p>}
    </form>
  );
}
