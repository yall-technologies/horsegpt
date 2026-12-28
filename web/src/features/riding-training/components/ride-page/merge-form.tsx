"use client";
import { useActionState, useId } from "react";
import { ConfirmButton } from "@core/ui/confirm-button";
import { Field, FormNote, Select } from "@/components/care/fields";
import { mergeRideAction } from "../../actions/merge-ride";
import type { FormResult } from "../../data/action-shared";

export function MergeForm({ logId, choices }: { logId: string; choices: { id: string; name: string }[] }) {
  const [result, action, pending] = useActionState<FormResult, FormData>(mergeRideAction, null);
  const id = useId();
  return (
    <form action={action} className="grid gap-2">
      <input type="hidden" name="id" value={logId} />
      <Field label="Merge with another ride from this day" htmlFor={id}>
        <Select id={id} name="other">{choices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
      </Field>
      <p className="text-[15px] text-muted">The two become this one ride, and the notes are joined. The other ride is then deleted, and its kudos, comments and heart rate readings go away.</p>
      <ConfirmButton label="Merge the two rides" confirmLabel="Tap again to merge" className="btn btn-secondary justify-self-start" disabled={pending} />
      <FormNote result={result} />
    </form>
  );
}
