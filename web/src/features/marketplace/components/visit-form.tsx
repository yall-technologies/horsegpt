"use client";
import { useActionState } from "react";
import { Button, cx } from "@core/ui";
import { keepTyped } from "@core/ui/keep-typed";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { askVisit } from "../actions/visit-ask";
import { TEXT, type FormResult } from "../domain/form";
import { ParentWrites } from "./parent-writes";

// The browser knows the member's clock, so the days are turned into exact times before they are sent.
const send = (prev: FormResult, f: FormData) => {
  for (const k of ["starts_at", "ends_at"]) {
    const v = String(f.get(k) ?? "");
    if (v) f.set(k, new Date(v).toISOString());
  }
  return askVisit(prev, f);
};

export function VisitForm({ listingId, minor }: { listingId: string; minor: boolean }) {
  const [r, run, pending] = useActionState(send, null);
  return (
    <form action={run} onSubmit={keepTyped(run)} className="grid gap-3">
      <input type="hidden" name="listing" value={listingId} />
      <Field label="What you're asking for" htmlFor="v-kind">
        <Select id="v-kind" name="kind" defaultValue="visit">
          <option value="visit">Come and see it</option>
          <option value="trial">Take it on trial</option>
          <option value="vet_check">Have a vet check it</option>
        </Select>
      </Field>
      <Field label="Day and time" htmlFor="v-start"><TextInput id="v-start" name="starts_at" type="datetime-local" required /></Field>
      <Field label="Until (for a trial, optional)" htmlFor="v-end"><TextInput id="v-end" name="ends_at" type="datetime-local" /></Field>
      {minor ? <ParentWrites /> : <>
      <Field label="Who is coming (optional)" htmlFor="v-who"><TextInput id="v-who" name="who" maxLength={TEXT.place} /></Field>
      <Field label="Note to the seller (optional)" htmlFor="v-note"><TextArea id="v-note" name="note" rows={3} maxLength={TEXT.body} /></Field>
      </>}
      <Button type="submit" variant="primary" disabled={pending} className="justify-self-start">{pending ? "Sending…" : "Send the request"}</Button>
      <p role="status" aria-live="polite" className={cx(!r && "sr-only", "text-[15px] font-semibold")}>{r?.message ?? ""}</p>
    </form>
  );
}
