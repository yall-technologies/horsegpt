"use client";
import { useActionState, useState } from "react";
import { Field, FormNote, TextInput } from "@/components/care/fields";
import { Button } from "@core/ui/button";
import { saveDeviceAction } from "../../actions/device-save";
import type { FormResult } from "../../data/action-shared";
import { HorseField } from "./horse-field";

export function TagForm({ horses }: { horses: { id: string; name: string }[] }) {
  const [round, setRound] = useState(0);
  const [result, action, pending] = useActionState<FormResult, FormData>(async (prev, fd) => {
    const r = await saveDeviceAction(prev, fd).catch(() => ({ ok: false, message: "No signal. Nothing was saved: try again." }));
    if (r?.ok) setRound((n) => n + 1);
    return r;
  }, null);
  return (
    <div className="grid gap-3">
      <form action={action} className="grid gap-4" key={round}>
        <input type="hidden" name="kind" value="tag" />
        <Field label="Label on the tag" htmlFor="tag-label" hint="For example: blue halter tag"><TextInput id="tag-label" name="label" required maxLength={60} autoComplete="off" aria-describedby="tag-label-hint" /></Field>
        <HorseField id="tag-horse" horses={horses} />
        <div><Button type="submit" variant="primary" icon="plus" disabled={pending}>Add tag</Button></div>
      </form>
      <FormNote result={result} />
    </div>
  );
}
