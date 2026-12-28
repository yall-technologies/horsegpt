"use client";
import { useState } from "react";
import { Field, Select, TextInput } from "@/components/care/fields";
import { HorseOptions } from "@/components/horses/horse-options";
import { Button } from "@core/ui/button";
import { isNoSignal } from "../../domain/upload-plan";
import { AudienceField } from "../audience-field";
import { sendRun, type RunFacts } from "../send-run";
import { putWaiting, removeWaiting } from "../upload/queue-store";
import { PatternPicker } from "./pattern-picker";
import type { FormSetup, RunDetails } from "./use-run-details";

const PERCENT = 100;
const NAME_MAX = 120;

export type Timing = Pick<RunFacts, "fps" | "start_ms" | "finish_ms" | "video_ms" | "plus_minus_ms" | "splits" | "marks">;
type Props = FormSetup & {
  id: string; userId: string; angleOf: string | null; video: { file: File; ref: string }; timing: Timing;
  details: RunDetails; change: (part: Partial<RunDetails>) => void; onSaved: (logId: string) => void;
};

/** The facts of a timed run and the button that sends it, or keeps it on the phone when there is no signal. */
export function SaveRunForm({ id, userId, angleOf, video, timing, details, change, onSaved, horses, today, rules, canShare, patterns }: Props) {
  const [sent, setSent] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kept, setKept] = useState(false);

  async function save() {
    const facts: RunFacts = {
      ...timing, angle_of: angleOf, animal: details.horse || null, audience: details.audience, run_on: details.date, pattern: details.pattern, size: details.size,
      arena: details.arena, event_name: details.eventName, ground: details.ground, tags: details.tags,
    };
    setError(null); setKept(false); setSent(0);
    try {
      const logId = await sendRun(video.file, facts, video.ref, setSent);
      await removeWaiting(video.ref).catch(() => {});
      onSaved(logId);
    } catch (e) {
      if (isNoSignal(e, navigator.onLine)) {
        await putWaiting({ ref: video.ref, userId, facts, file: video.file, added: Date.now(), keepHours: rules.retryHours }).then(
          () => setKept(true),
          () => setError("No signal, and this phone couldn't keep a copy. Leave this page open and try again."),
        );
      } else setError(`${(e as Error).message} Your times are still here.`);
    }
    setSent(null);
  }

  const toggle = (tag: string) => change({ tags: details.tags.includes(tag) ? details.tags.filter((t) => t !== tag) : [...details.tags, tag] });

  return (
    <form onSubmit={(e) => { e.preventDefault(); void save(); }} className="grid gap-3 sm:grid-cols-2">
      {angleOf && <p className="text-[15px] sm:col-span-2">This will be saved as another camera angle of the run you came from.</p>}
      <Field label="Horse" htmlFor={`${id}-horse`}>
        <Select id={`${id}-horse`} name="horse" value={details.horse} onChange={(e) => change({ horse: e.target.value })}>
          <option value="">No horse</option>
          <HorseOptions horses={horses} />
        </Select>
      </Field>
      <Field label="Date of the run" htmlFor={`${id}-date`}>
        <TextInput id={`${id}-date`} name="date" type="date" value={details.date} max={today} onChange={(e) => change({ date: e.target.value })} />
      </Field>
      <Field label="Arena" htmlFor={`${id}-arena`}>
        <TextInput id={`${id}-arena`} value={details.arena} maxLength={NAME_MAX} onChange={(e) => change({ arena: e.target.value })} />
      </Field>
      <Field label="Event" htmlFor={`${id}-event`}>
        <TextInput id={`${id}-event`} value={details.eventName} maxLength={NAME_MAX} onChange={(e) => change({ eventName: e.target.value })} />
      </Field>
      <div className="sm:col-span-2"><PatternPicker id={`${id}-save`} patterns={patterns} details={details} change={change} /></div>
      <details className="sm:col-span-2">
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">More details</summary>
        <div className="grid gap-3 pt-2">
          <Field label="Ground" htmlFor={`${id}-ground`}>
            <Select id={`${id}-ground`} value={details.ground} onChange={(e) => change({ ground: e.target.value })}>
              <option value="">Not said</option>
              {rules.ground.map((g) => <option key={g} value={g}>{g}</option>)}
            </Select>
          </Field>
          {rules.tagsMax > 0 && rules.tags.length > 0 && (
            <fieldset className="grid gap-1 sm:grid-cols-2">
              <legend className="mb-1 font-semibold">Tags (up to {rules.tagsMax})</legend>
              {rules.tags.map((t) => (
                <label key={t} className="flex min-h-11 items-center gap-2">
                  <input type="checkbox" className="h-5 w-5" checked={details.tags.includes(t)} disabled={!details.tags.includes(t) && details.tags.length >= rules.tagsMax} onChange={() => toggle(t)} />
                  {t}
                </label>
              ))}
            </fieldset>
          )}
        </div>
      </details>
      <div className="sm:col-span-2"><AudienceField id={`${id}-who`} value={details.audience} onChange={(audience) => change({ audience })} canShare={canShare} hasHorse={Boolean(details.horse)} /></div>
      <div className="grid gap-2 sm:col-span-2">
        <Button type="submit" variant="primary" disabled={sent !== null}>{sent === null ? "Save the run and its video" : `Sending the video… ${Math.round(sent * PERCENT)}%`}</Button>
        {sent !== null && <progress className="w-full" max={1} value={sent} aria-label="Sending the video" />}
        <p role="status" aria-live="polite" className={kept ? "rounded-[12px] border border-line bg-teal-soft px-3 py-2" : "sr-only"}>
          {kept ? "No signal. The run and its video are kept on this phone and will be sent when you have signal." : ""}
        </p>
        {error && <p role="alert" className="rounded-[12px] border border-error-line bg-error-soft px-3 py-2">{error}</p>}
      </div>
    </form>
  );
}
