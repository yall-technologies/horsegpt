"use client";
import { useActionState, useId } from "react";
import { addJournalAction } from "@/app/(app)/horses/[id]/journal-actions";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Button } from "@/components/ui/button";

export function JournalForm({ animalId, today }: { animalId: string; today: string }) {
  const id = useId();
  const [r, act, pending] = useActionState(addJournalAction, null);
  return (
    <form action={act} className="grid gap-3" aria-label="Add a journal note">
      <input type="hidden" name="animal" value={animalId} />
      <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
        <Field label="Title (optional)" htmlFor={`${id}-t`}><TextInput id={`${id}-t`} name="title" maxLength={120} placeholder="Ride, show, how she felt" /></Field>
        <Field label="Day" htmlFor={`${id}-d`}><TextInput id={`${id}-d`} name="date" type="date" defaultValue={today} max={today} /></Field>
      </div>
      <Field label="Note" htmlFor={`${id}-b`}><TextArea id={`${id}-b`} name="body" required maxLength={4000} rows={4} /></Field>
      <div><Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving..." : "Save note"}</Button></div>
      <Note r={r} />
    </form>
  );
}
