"use client";
import { startTransition, useActionState, type FormEvent } from "react";
import { Field, FormNote, Select, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { CopyButton } from "@core/ui/copy-button";
import { pairTimerAction } from "../actions/pair-timer";

/** Pair a timer. Its key shows here once, right after pairing. */
export function PairTimerForm({ eventId, classes }: { eventId: string; classes: { id: string; name: string }[] }) {
  const [result, run, pending] = useActionState(pairTimerAction, null);
  // Posted by hand so a refused form keeps what was typed.
  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    startTransition(() => run(f));
  };
  return (
    <div className="grid gap-3">
      <form action={run} onSubmit={onSubmit} className="grid gap-3">
        <h3>Pair a timer</h3>
        <input type="hidden" name="event" value={eventId} />
        <div className="grid gap-3 md:grid-cols-3">
          <Field label="Timer name" htmlFor="timer-name"><TextInput id="timer-name" name="name" required maxLength={60} placeholder="Main gate timer" /></Field>
          <Field label="Arena" htmlFor="timer-arena"><TextInput id="timer-arena" name="arena" maxLength={60} /></Field>
          <Field label="Class it is timing" htmlFor="timer-class">
            <Select id="timer-class" name="class" defaultValue=""><option value="">Pick later</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>
          </Field>
        </div>
        <Button type="submit" disabled={pending} aria-busy={pending} className="justify-self-start">{pending ? "Working…" : "Pair timer"}</Button>
        <FormNote result={result} />
      </form>
      {result?.key && (
        <div className="grid gap-2 rounded-[14px] border border-gold-line bg-gold-soft p-4">
          <p className="font-semibold">Copy it now. It isn&apos;t shown again.</p>
          <code className="break-all rounded-[10px] border border-line bg-card px-3 py-2">{result.key}</code>
          <CopyButton text={result.key} label="Copy the key" />
        </div>
      )}
    </div>
  );
}
