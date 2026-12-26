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
import { HOW_LABEL, LOG_KINDS } from "../../domain/ride-core";
import { RATING_MAX } from "../../config/limits";

export type HorseOption = { id: string; name: string };
type Initial = { id: string; animal_id: string | null; kind: string; on_date: string; minutes: number | null; what: string | null; how_it_went: number | null; notes: string | null; riding_for?: string | null; rate_cents?: number | null; rate_per?: string | null; billable?: boolean };

const NO_SIGNAL: FormResult = { ok: false, message: "No signal, or the server didn't answer. Nothing was saved: try again when you're back online." };

/** "How did it go?" as five big radio buttons (1 to 5). */
export function HowPicker({ name = "how", defaultValue, legend = "How did it go? (optional)" }: { name?: string; defaultValue?: number | null; legend?: string }) {
  const [v, setV] = useState<string>(defaultValue ? String(defaultValue) : "");
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-[15px] font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {Array.from({ length: RATING_MAX }, (_, i) => i + 1).map((n) => (
          <label key={n} className={`inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-[12px] border-[1.5px] px-3.5 font-semibold has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-teal ${v === String(n) ? "border-teal bg-teal text-white" : "border-line bg-card text-ink"}`}>
            <input type="radio" name={name} value={n} checked={v === String(n)} onChange={() => setV(String(n))} className="sr-only" />
            {n} · {HOW_LABEL[n]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Log a session by hand, or change one (when initial is given). */
export function LogForm({ horses, today, initial, defaultHorse, links }: { horses: HorseOption[]; today: string; initial?: Initial; defaultHorse?: string; links?: LinkRef[] }) {
  const editing = Boolean(initial);
  const [round, setRound] = useState(0);
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, fd) => {
    let r: FormResult;
    try { r = await (editing ? updateLogAction : logSessionAction)(prev, fd); } catch { r = NO_SIGNAL; }
    if (r?.ok && !editing) setRound((n) => n + 1);
    return r;
  }, null);
  const [kind, setKind] = useState(initial?.kind ?? "ride");
  const id = useId();
  return (
    <form action={action} className="grid gap-4" key={round}>
      {initial && <input type="hidden" name="id" value={initial.id} />}
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="What kind of session" htmlFor={`${id}-kind`}>
          <Select id={`${id}-kind`} name="kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            {LOG_KINDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            {initial?.kind === "run" && <option value="run">Timed run</option>}
          </Select>
        </Field>
        {kind !== "fitness" ? (
          <Field label="Horse" htmlFor={`${id}-horse`} hint={horses.length ? undefined : "Add a horse on the Horses page to log rides on it."}>
            <Select id={`${id}-horse`} name="horse" defaultValue={initial ? initial.animal_id ?? "" : defaultHorse ?? horses[0]?.id ?? ""}>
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
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" variant="primary" icon="check" disabled={pending}>{pending ? "Saving…" : editing ? "Save changes" : "Save session"}</Button>
      </div>
      <FormNote result={result} />
      {result?.ok && result.id && !editing && <p><Link href={`/ride/${result.id}`}>See the session</Link> or <Link href="/ride">go back to Riding</Link>.</p>}
    </form>
  );
}
