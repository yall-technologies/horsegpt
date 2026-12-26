"use client";
import { useActionState } from "react";
import { setReminderAction } from "../actions/set-reminder";
import { Field, Select } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Button } from "@core/ui";

export function SetReminderForm({ items }: { items: { id: string; label: string }[] }) {
  const [r, action, pending] = useActionState(setReminderAction, null);
  return (
    <form action={action} className="grid gap-4">
      <Field label="Which date" htmlFor="rem-event">
        <Select id="rem-event" name="event" required defaultValue="">
          <option value="" disabled>Pick a date</option>
          {items.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}
        </Select>
      </Field>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Remind me" htmlFor="rem-when">
          <Select id="rem-when" name="when" defaultValue="day">
            <option value="hour">An hour before</option><option value="day">The day before</option><option value="week">A week before</option><option value="both">A week before and the day before</option><option value="none">Stop reminding me</option>
          </Select>
        </Field>
        <Field label="Remind me by" htmlFor="rem-channel">
          <Select id="rem-channel" name="channel" defaultValue="app"><option value="app">In the app</option><option value="email">By email</option><option value="both">In the app and by email</option></Select>
        </Field>
      </div>
      <div><Button type="submit" variant="primary" icon="bell" disabled={pending}>{pending ? "Setting..." : "Set reminder"}</Button></div>
      <Note r={r} />
    </form>
  );
}
