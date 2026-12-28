"use client";
import { useActionState, useId } from "react";
import { Button } from "@core/ui/button";
import { Field, FormNote, TextArea } from "@/components/care/fields";
import { CoachPicker } from "@/components/coaching/coach-picker";
import { inviteCoachAction } from "../../actions/invite-coach";
import type { FormResult } from "../../domain/form";

const NOTE_MAX = 500;
/** Opens this one run to a coach. */
export function CoachInvite({ logId }: { logId: string }) {
  const id = useId();
  const [result, action, pending] = useActionState<FormResult, FormData>(inviteCoachAction, null);
  return (
    <form action={action} className="grid gap-3">
      <h3 className="text-[17px]">Invite a coach</h3>
      <input type="hidden" name="log" value={logId} />
      <CoachPicker idPrefix={id} />
      <Field label="A note for your coach (if you like)" htmlFor={`${id}-note`}><TextArea id={`${id}-note`} name="note" maxLength={NOTE_MAX} /></Field>
      <div><Button type="submit" variant="primary" disabled={pending}>{pending ? "Inviting…" : "Invite coach"}</Button></div>
      <FormNote result={result} />
    </form>
  );
}
