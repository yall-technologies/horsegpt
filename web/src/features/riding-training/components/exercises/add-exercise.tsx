"use client";
import { useId, useState } from "react";
import { Button } from "@core/ui/button";
import { Field, FormNote, Select, TextArea, TextInput } from "@/components/care/fields";
import { exerciseSaveAction } from "../../actions/exercise-save";
import { MAX_ITEM_MINUTES } from "../../config/limits";
import type { Group } from "../../domain/exercises";
import type { FormResult } from "../../data/action-shared";
import { useRideAction } from "../plans/use-ride-action";

export function AddExercise({ groups }: { groups: Group[] }) {
  const id = useId();
  const [round, setRound] = useState(0);
  const [result, action, pending] = useRideAction(async (prev: FormResult, fd: FormData) => {
    const r = await exerciseSaveAction(prev, fd);
    if (r?.ok) setRound((n) => n + 1); // empty the form after a save
    return r;
  });
  return (
    <form action={action} className="grid gap-3">
      <div key={round} className="grid gap-3 md:grid-cols-3">
        <Field label="Name" htmlFor={`${id}-name`} hint="Using one of your own names again replaces it.">
          <TextInput id={`${id}-name`} name="name" required maxLength={80} autoComplete="off" aria-describedby={`${id}-name-hint`} />
        </Field>
        <Field label="Group" htmlFor={`${id}-group`}>
          <Select id={`${id}-group`} name="group" defaultValue={groups[0]?.key}>
            {groups.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
          </Select>
        </Field>
        <Field label="Minutes" htmlFor={`${id}-min`}>
          <TextInput id={`${id}-min`} name="minutes" type="number" min={0} max={MAX_ITEM_MINUTES} defaultValue={10} />
        </Field>
        <Field label="How to do it" htmlFor={`${id}-how`} className="md:col-span-3">
          <TextArea id={`${id}-how`} name="how" maxLength={1000} />
        </Field>
        <Field label="Lesson link (optional)" htmlFor={`${id}-video`} hint="A web address that starts with https://" className="md:col-span-3">
          <TextInput id={`${id}-video`} name="video" type="url" maxLength={300} autoComplete="off" aria-describedby={`${id}-video-hint`} />
        </Field>
        <label className="flex min-h-12 items-center gap-2 md:col-span-3"><input type="checkbox" name="share" className="h-5 w-5" /> Let other riders use it</label>
      </div>
      <Button type="submit" variant="primary" icon="plus" disabled={pending} className="justify-self-start">{pending ? "Saving…" : "Add exercise"}</Button>
      <FormNote result={result} />
    </form>
  );
}
