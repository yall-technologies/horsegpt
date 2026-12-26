"use client";
import { useActionState } from "react";
import { addOwnReminderAction } from "../actions/add-own-reminder";
import { Field, Select, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Button } from "@core/ui";
import { HorseOptions } from "@/components/horses/horse-options";

export function AddDateForm({ horses, today, startOpen }: { horses: { id: string; name: string }[]; today: string; startOpen?: boolean }) {
  const [r, action, pending] = useActionState(addOwnReminderAction, null);
  if (!startOpen) {
    return <ButtonLinkLike />;
  }
  return (
    <form action={action} className="grid gap-3 rounded-[16px] border border-line bg-card p-4">
      <h2>Add a date</h2>
      <Field label="What" htmlFor="add-title"><TextInput id="add-title" name="title" required maxLength={200} /></Field>
      <div className="grid gap-3 md:grid-cols-3">
        <Field label="For" htmlFor="add-about">
          <Select id="add-about" name="about" defaultValue="me">
            <option value="me">Me (only I see it)</option>
            <HorseOptions horses={horses} />
          </Select>
        </Field>
        <Field label="Day" htmlFor="add-date"><TextInput id="add-date" name="date" type="date" required min={today} defaultValue={today} /></Field>
        <Field label="Time (optional)" htmlFor="add-time"><TextInput id="add-time" name="time" type="time" /></Field>
      </div>
      <input type="hidden" name="when" value="day" />
      <input type="hidden" name="channel" value="app" />
      <div><Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving..." : "Save date"}</Button></div>
      <Note r={r} />
    </form>
  );
}

function ButtonLinkLike() {
  return <a href="/calendar?add=1" className="inline-flex min-h-12 items-center rounded-[12px] border-[1.5px] border-teal bg-teal px-4 font-semibold text-white no-underline">Add a date</a>;
}
