"use client";
import { useActionState, useId, useState } from "react";
import { addEventAction, type FormResult } from "@/app/(app)/care/actions";
import { Button } from "@/components/ui/button";
import { AREAS, type AreaSlug } from "@/lib/areas";
import type { HorseOption } from "./add-record-form";
import { Field, FormNote, Select, TextArea, TextInput } from "./fields";

// Put something on the one calendar: a visit, a due date, a show, a chore. One date or repeating, with a reminder.
export function AddEventForm({ horses, defaultArea = "health", defaultHorse, defaultDate, onDone }: {
  horses: HorseOption[]; defaultArea?: AreaSlug; defaultHorse?: string | null; defaultDate: string; onDone?: (message: string) => void;
}) {
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, fd) => {
    let r: FormResult;
    try { r = await addEventAction(prev, fd); } catch { r = { ok: false, message: "No signal, or the server didn't answer. Nothing was saved: try again when you're back online." }; }
    if (r?.ok) onDone?.(r.message);
    return r;
  }, null);
  const id = useId();
  return (
    <form action={action} className="grid gap-4">
      <Field label="What is it" htmlFor={`${id}-title`} hint="For example: Farrier visit, Entries close, Vet recheck">
        <TextInput id={`${id}-title`} name="title" required maxLength={120} aria-describedby={`${id}-title-hint`} />
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Date" htmlFor={`${id}-date`}>
          <TextInput id={`${id}-date`} name="date" type="date" required defaultValue={defaultDate} />
        </Field>
        <Field label="Time (optional)" htmlFor={`${id}-time`} hint="Leave empty for all day.">
          <TextInput id={`${id}-time`} name="time" type="time" aria-describedby={`${id}-time-hint`} />
        </Field>
      </div>
      <HorsePicker horses={horses} defaultHorse={defaultHorse} idPrefix={id} />
      <Field label="Repeats" htmlFor={`${id}-repeat`}>
        <Select id={`${id}-repeat`} name="repeat" defaultValue="">
          <option value="">Does not repeat</option>
          <option value="daily">Every day</option>
          <option value="w1">Every week</option>
          <option value="w2">Every 2 weeks</option>
          <option value="w4">Every 4 weeks</option>
          <option value="w5">Every 5 weeks</option>
          <option value="w6">Every 6 weeks</option>
          <option value="w8">Every 8 weeks</option>
          <option value="m1">Every month</option>
          <option value="m3">Every 3 months</option>
          <option value="m6">Every 6 months</option>
          <option value="yearly">Every year</option>
        </Select>
      </Field>
      <details className="rounded-[14px] border border-line bg-card">
        <summary className="flex min-h-14 cursor-pointer items-center px-4 font-semibold">More options: area, reminder, notes</summary>
        <div className="grid gap-4 border-t border-line p-4 md:grid-cols-2">
          <Field label="Area" htmlFor={`${id}-area`}>
            <Select id={`${id}-area`} name="area" defaultValue={defaultArea}>
              {AREAS.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}
            </Select>
          </Field>
          <Field label="How many times (optional)" htmlFor={`${id}-count`} hint="For a series that ends, like 10 doses.">
            <TextInput id={`${id}-count`} name="count" type="number" min={1} max={1000} inputMode="numeric" aria-describedby={`${id}-count-hint`} />
          </Field>
          <Field label="Remind me" htmlFor={`${id}-remind`}>
            <Select id={`${id}-remind`} name="remind" defaultValue="day">
              <option value="none">No reminder</option>
              <option value="day">The day before</option>
              <option value="week">A week before</option>
              <option value="both">A week before and the day before</option>
            </Select>
          </Field>
          <Field label="Remind me by" htmlFor={`${id}-channel`}>
            <Select id={`${id}-channel`} name="channel" defaultValue="app">
              <option value="app">In the app</option>
              <option value="email">Email</option>
            </Select>
          </Field>
          <Field label="Notes (optional)" htmlFor={`${id}-notes`} className="md:col-span-2">
            <TextArea id={`${id}-notes`} name="notes" maxLength={2000} />
          </Field>
        </div>
      </details>
      <div><Button type="submit" variant="primary" icon="plus" disabled={pending}>{pending ? "Adding…" : "Add to calendar"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}

// Tick one, several, or none (none means the whole barn). Each ticked horse is saved on the same calendar item.
function HorsePicker({ horses, defaultHorse, idPrefix }: { horses: HorseOption[]; defaultHorse?: string | null; idPrefix: string }) {
  const [picked, setPicked] = useState<string[]>(defaultHorse ? [defaultHorse] : []);
  const [q, setQ] = useState("");
  const shown = q.trim() ? horses.filter((h) => h.name.toLowerCase().includes(q.trim().toLowerCase())) : horses;
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  if (!horses.length) return <p className="text-muted">No horses on your list yet, so this goes on the calendar for the whole barn.</p>;
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 font-semibold">Which horses</legend>
      <p className="hint" id={`${idPrefix}-horses-hint`}>{picked.length ? `${picked.length} ${picked.length === 1 ? "horse" : "horses"} picked.` : "None picked: it goes on the calendar for the whole barn."}</p>
      {horses.length > 6 && <TextInput type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your horses" aria-label="Search your horses" />}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => setPicked(horses.map((h) => h.id))} className="min-h-12 rounded-[12px] border-[1.5px] border-line bg-card px-4 font-semibold">All {horses.length}</button>
        {picked.length > 0 && <button type="button" onClick={() => setPicked([])} className="min-h-12 rounded-[12px] px-4 font-semibold text-teal underline">Clear</button>}
      </div>
      <div className="max-h-[280px] overflow-y-auto rounded-[14px] border border-line bg-card">
        {shown.map((h) => (
          <label key={h.id} className="flex min-h-14 cursor-pointer items-center gap-3 border-b border-line px-4 last:border-b-0 hover:bg-soft">
            <input type="checkbox" className="h-6 w-6 shrink-0 accent-[var(--color-teal)]" checked={picked.includes(h.id)} onChange={() => toggle(h.id)} />
            <span className="min-w-0 truncate" title={h.name}>{h.name}</span>
          </label>
        ))}
        {!shown.length && <p className="px-4 py-3 text-muted">No horse by that name.</p>}
      </div>
      {picked.map((id) => <input key={id} type="hidden" name="horse" value={id} />)}
    </fieldset>
  );
}
