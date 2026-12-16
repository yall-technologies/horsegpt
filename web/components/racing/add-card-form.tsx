"use client";
import { useActionState, useId, useMemo, useState } from "react";
import { addCardAction, type FormResult } from "@/app/(app)/race-picks/actions";
import { Button } from "@/components/ui/button";
import { Field, FormNote, Select, TextArea, TextInput } from "@/components/care/fields";
import { parseRaceCsv } from "@/lib/race-picks";

const EXAMPLE = "1, Sample Dancer, Sample Jockey, Sample Trainer, 5-2\n2, Sample Comet, Sample Rider, Sample Barn, 3-1";

// Add a race card: the race, then its horses typed, pasted or read from a CSV file. Shows what it read before saving.
export function AddCardForm({ today }: { today: string }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, fd) => {
    try { return await addCardAction(prev, fd); } catch (e) {
      if (e && typeof e === "object" && "digest" in e && String((e as { digest?: string }).digest).startsWith("NEXT_REDIRECT")) throw e;
      return { ok: false, message: "No signal, or the server didn't answer. Nothing was saved: try again." };
    }
  }, null);
  const [text, setText] = useState("");
  const [fileNote, setFileNote] = useState("");
  const read = useMemo(() => (text.trim() ? parseRaceCsv(text) : null), [text]);
  const id = useId();

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 200_000) { setFileNote("That file is too big for one race. Use a CSV with one line per horse."); return; }
    setFileNote(`Read ${file.name}.`);
    setText(await file.text());
  }

  return (
    <form action={action} className="grid gap-5">
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Track" htmlFor={`${id}-track`} className="md:col-span-2">
          <TextInput id={`${id}-track`} name="track" required maxLength={80} placeholder="Sample Downs" autoComplete="off" />
        </Field>
        <Field label="Race number" htmlFor={`${id}-no`}>
          <TextInput id={`${id}-no`} name="raceNo" type="number" min={1} max={30} required defaultValue={1} inputMode="numeric" />
        </Field>
        <Field label="Date" htmlFor={`${id}-date`}>
          <TextInput id={`${id}-date`} name="date" type="date" required defaultValue={today} />
        </Field>
        <Field label="Distance" htmlFor={`${id}-dist`} hint="For example 6 f or 1 1/16 mi">
          <TextInput id={`${id}-dist`} name="distance" maxLength={30} aria-describedby={`${id}-dist-hint`} autoComplete="off" />
        </Field>
        <Field label="Surface" htmlFor={`${id}-surface`}>
          <Select id={`${id}-surface`} name="surface" defaultValue="dirt">
            <option value="dirt">Dirt</option><option value="turf">Turf</option><option value="synthetic">Synthetic</option><option value="other">Other</option>
          </Select>
        </Field>
        <Field label="Kind of race (optional)" htmlFor={`${id}-type`} hint="For example Maiden, Allowance, Stakes" className="md:col-span-3">
          <TextInput id={`${id}-type`} name="raceType" maxLength={60} aria-describedby={`${id}-type-hint`} autoComplete="off" />
        </Field>
      </div>
      <Field label="Horses in the race" htmlFor={`${id}-entries`}
        hint={<>One horse a line: program number, horse, jockey, trainer, morning line. Paste from a spreadsheet, or pick a CSV file below.</>}>
        <TextArea id={`${id}-entries`} name="entries" rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder={EXAMPLE}
          aria-describedby={`${id}-entries-hint`} className="font-mono text-[15px]" />
      </Field>
      <div className="field">
        <label htmlFor={`${id}-file`}>Or read a CSV file</label>
        <input id={`${id}-file`} type="file" accept=".csv,text/csv,text/plain" onChange={onFile} className="text-[15px]" />
        {fileNote && <p className="hint" role="status">{fileNote}</p>}
      </div>
      {read && (
        <div className="rounded-[12px] border border-line bg-side p-3 text-[15px]" aria-live="polite">
          <p className="font-semibold">{read.entries.length} {read.entries.length === 1 ? "horse" : "horses"} read</p>
          {read.entries.length > 0 && <p className="text-muted long-text">{read.entries.map((e) => `${e.programNo} ${e.horseName}`).join(" · ")}</p>}
          {read.problems.length > 0 && <ul className="mt-1 list-disc pl-5">{read.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
        </div>
      )}
      <div><Button type="submit" variant="primary" icon="check" disabled={pending}>{pending ? "Saving…" : "Save race"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}
