"use client";
import { useActionState, useId } from "react";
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
        <Field label="Area" htmlFor={`${id}-area`}>
          <Select id={`${id}-area`} name="area" defaultValue={defaultArea}>
            {AREAS.map((a) => <option key={a.slug} value={a.slug}>{a.name}</option>)}
          </Select>
        </Field>
        <Field label="Horse" htmlFor={`${id}-horse`}>
          <Select id={`${id}-horse`} name="horse" defaultValue={defaultHorse ?? ""}>
            <option value="">All horses or the whole barn</option>
            {horses.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </Select>
        </Field>
        <Field label="Date" htmlFor={`${id}-date`}>
          <TextInput id={`${id}-date`} name="date" type="date" required defaultValue={defaultDate} />
        </Field>
        <Field label="Time (optional)" htmlFor={`${id}-time`} hint="Leave empty for all day.">
          <TextInput id={`${id}-time`} name="time" type="time" aria-describedby={`${id}-time-hint`} />
        </Field>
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
      </div>
      <Field label="Notes (optional)" htmlFor={`${id}-notes`}>
        <TextArea id={`${id}-notes`} name="notes" maxLength={2000} />
      </Field>
      <div><Button type="submit" variant="primary" icon="plus" disabled={pending}>{pending ? "Adding…" : "Add to calendar"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}
