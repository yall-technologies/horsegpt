"use client";
import { useActionState, useId } from "react";
import { inviteAction } from "@/app/(app)/barn/team/actions";
import { CopyField } from "@/components/barn/copy-field";
import { Field, TextInput } from "@/components/care/fields";
import { Note } from "@/components/riding/dialog";
import { Button } from "@/components/ui/button";

// Ask the horse's owner to join my practice page as a client (needed before I can bill them). Makes a one-time link for their email.
export function InviteOwner({ practice }: { practice: string }) {
  const id = useId();
  const [r, action, pending] = useActionState(inviteAction, null);
  return (
    <form action={action} className="grid gap-3" aria-label="Invite the owner as a client">
      <input type="hidden" name="barn" value={practice} />
      <input type="hidden" name="role" value="client" />
      <Field label="Owner's email" htmlFor={`${id}-email`} hint="The link only works for this email."><TextInput id={`${id}-email`} name="email" type="email" required autoComplete="off" maxLength={200} aria-describedby={`${id}-email-hint`} /></Field>
      <div><Button type="submit" icon="invite" disabled={pending}>{pending ? "Making the link..." : "Make invite link"}</Button></div>
      <Note r={r} />
      {r?.ok && r.link && <CopyField label="Invite link" value={r.link} />}
    </form>
  );
}
