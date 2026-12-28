"use client";
import Link from "next/link";
import { useActionState, useId, useState } from "react";
import { Field, FormNote, Select, TextArea, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { addChallengeAction } from "../../actions/challenge-add";
import type { FormResult } from "../../data/action-shared";
import { CHALLENGE_ABOUT_CHARS, CHALLENGE_MAX_DAYS, CHALLENGE_MEASURES, CHALLENGE_TITLE_CHARS, measureLabel } from "../../domain/challenges";
import type { Units } from "../../domain/ride-words";

export function ChallengeForm({ units, today }: { units: Units; today: string }) {
  const [round, setRound] = useState(0);
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, fd) => {
    const r = await addChallengeAction(prev, fd).catch(() => ({ ok: false, message: "No signal. Nothing was saved: try again." }));
    if (r?.ok) setRound((n) => n + 1);
    return r;
  }, null);
  const id = useId();
  return (
    <div className="grid gap-3">
      <form action={action} className="grid gap-4" key={round}>
        <Field label="Name" htmlFor={`${id}-t`}><TextInput id={`${id}-t`} name="title" required maxLength={CHALLENGE_TITLE_CHARS} autoComplete="off" /></Field>
        <Field label="What it's about (optional)" htmlFor={`${id}-a`}><TextArea id={`${id}-a`} name="about" maxLength={CHALLENGE_ABOUT_CHARS} /></Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="What it counts" htmlFor={`${id}-m`}>
            <Select id={`${id}-m`} name="measure">{CHALLENGE_MEASURES.map((m) => <option key={m} value={m}>{measureLabel(m, units)}</option>)}</Select>
          </Field>
          <Field label="Target (optional)" htmlFor={`${id}-g`} hint="A number everyone is working toward.">
            <TextInput id={`${id}-g`} name="target" inputMode="decimal" maxLength={10} autoComplete="off" aria-describedby={`${id}-g-hint`} />
          </Field>
          <Field label="First day" htmlFor={`${id}-s`}><TextInput id={`${id}-s`} name="starts" type="date" required defaultValue={today} /></Field>
          <Field label="Last day" htmlFor={`${id}-e`} hint={`Up to ${CHALLENGE_MAX_DAYS} days after the first.`}>
            <TextInput id={`${id}-e`} name="ends" type="date" required min={today} aria-describedby={`${id}-e-hint`} />
          </Field>
          <Field label="Who can join" htmlFor={`${id}-v`}>
            <Select id={`${id}-v`} name="visibility" defaultValue="members"><option value="members">Any member</option><option value="private">Only me</option></Select>
          </Field>
        </div>
        <div><Button type="submit" variant="primary" icon="check" disabled={pending}>{pending ? "Saving…" : "Make challenge"}</Button></div>
      </form>
      <FormNote result={result} />
      {result?.ok && result.id && <Link href={`/ride/challenges/${result.id}`} className="inline-flex min-h-12 items-center font-semibold">Open your new challenge</Link>}
    </div>
  );
}
