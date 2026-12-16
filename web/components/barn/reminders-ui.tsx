"use client";
import { useActionState } from "react";
import { dismissAction, setReminderAction } from "@/app/(app)/reminders/actions";
import { Field, Select } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Badge, Button } from "@/components/ui";

export function ReminderRow({ id, kind, title, when }: { id: string; kind: string; title: string; when: string }) {
  const [r, action, pending] = useActionState(dismissAction, null);
  return (
    <li className="grid gap-2 rounded-[16px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-center gap-2"><Badge tone="teal">{kind}</Badge><span className="text-[15px] text-muted">{when}</span></div>
      <p className="font-semibold">{title}</p>
      <form action={action} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="id" value={id} />
        <Button type="submit" size="sm" icon="check" disabled={pending} aria-label={`Dismiss: ${title}`}>Dismiss</Button>
      </form>
      <Note r={r} />
    </li>
  );
}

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
            <option value="hour">An hour before</option><option value="day">The day before</option><option value="week">A week before</option><option value="both">A week before and the day before</option>
          </Select>
        </Field>
        <Field label="Remind me by" htmlFor="rem-channel">
          <Select id="rem-channel" name="channel" defaultValue="app"><option value="app">In the app</option><option value="email">Email</option></Select>
        </Field>
      </div>
      <div><Button type="submit" variant="primary" icon="bell" disabled={pending}>{pending ? "Setting..." : "Set reminder"}</Button></div>
      <Note r={r} />
    </form>
  );
}
