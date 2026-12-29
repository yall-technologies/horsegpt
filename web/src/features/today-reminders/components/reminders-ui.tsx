"use client";
import { useActionState } from "react";
import { addOwnReminderAction } from "../actions/add-own-reminder";
import { setReminderAction } from "../actions/set-reminder";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Button } from "@core/ui";
import { HorseOptions } from "@/components/horses/horse-options";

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

// A reminder for me (default), or for one horse. Not tied to an existing date: makes its own.
export function OwnReminderForm({ horses, today }: { horses: { id: string; name: string }[]; today: string }) {
  const [r, action, pending] = useActionState(addOwnReminderAction, null);
  return (
    <form action={action} className="grid gap-4">
      <Field label="Remind me to" htmlFor="own-title"><TextInput id="own-title" name="title" required maxLength={200} placeholder="Call the vet, renew my membership, pack for the show" /></Field>
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="For" htmlFor="own-about">
          <Select id="own-about" name="about" defaultValue="me">
            <option value="me">Me (only I see it)</option>
            <HorseOptions horses={horses} />
          </Select>
        </Field>
        <Field label="Day" htmlFor="own-date"><TextInput id="own-date" name="date" type="date" required min={today} defaultValue={today} /></Field>
        <Field label="Time (optional)" htmlFor="own-time"><TextInput id="own-time" name="time" type="time" /></Field>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Alert me" htmlFor="own-when">
          <Select id="own-when" name="when" defaultValue="day">
            <option value="">Only show it on the day</option><option value="hour">An hour before (needs a time)</option><option value="day">The day before</option><option value="week">A week before</option><option value="both">A week before and the day before</option>
          </Select>
        </Field>
        <Field label="Alert me by" htmlFor="own-channel">
          <Select id="own-channel" name="channel" defaultValue="app"><option value="app">In the app</option><option value="email">Email</option></Select>
        </Field>
      </div>
      <div><Button type="submit" variant="primary" icon="bell" disabled={pending}>{pending ? "Saving..." : "Save reminder"}</Button></div>
      <Note r={r} />
    </form>
  );
}
