"use client";
import { useActionState, useId, useState } from "react";
import { REASON_MAX } from "@/lib/community-core";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { Field, TextArea } from "@/components/care/fields";
import type { ActionResult } from "./action-form";

// Agree / Disagree / Can't tell on one claim. A note is needed to disagree (plan section 7).
export function AuditVote({ claimId, action, label }: { claimId: string; action: (p: ActionResult, f: FormData) => Promise<ActionResult>; label: string }) {
  const [result, run, pending] = useActionState(action, null);
  const [note, setNote] = useState("");
  const id = useId();
  if (result?.ok) {
    return <p role="status" aria-live="polite" className="flex items-center gap-2 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3 py-2.5 font-semibold"><Icon name="check" className="text-ok" />{result.message}</p>;
  }
  return (
    <form action={run} className="grid gap-3" aria-label={`Your vote on ${label}`}>
      <input type="hidden" name="claim" value={claimId} />
      <Field label="Note (needed to disagree)" htmlFor={`${id}-n`} hint={`${note.length} of ${REASON_MAX}`}>
        <TextArea id={`${id}-n`} name="note" maxLength={REASON_MAX} value={note} onChange={(e) => setNote(e.target.value)} className="min-h-16" aria-describedby={`${id}-n-hint`} />
      </Field>
      {result && !result.ok && <p role="alert" className="rounded-[12px] border border-[#E7B8B1] bg-error-soft px-3 py-2 font-semibold">{result.message}</p>}
      <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
        <Button type="submit" name="vote" value="agree" variant="primary" disabled={pending}>Agree with the claim</Button>
        <Button type="submit" name="vote" value="disagree" disabled={pending}>Disagree</Button>
        <Button type="submit" name="vote" value="cant_tell" disabled={pending}>Can&apos;t tell</Button>
      </div>
    </form>
  );
}
