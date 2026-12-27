"use client";
import Link from "next/link";
import { useId, useState } from "react";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { Button } from "@core/ui";
import { sendRequestAction } from "../actions/send-request";
import type { FormResult } from "../domain/form";
import { HaulAskHorses, type MyHorse } from "./haul-ask-horses";
import { HAUL_MAX } from "./haul-limits";

// "Ask for a space" on a trailer with room, "Offer to haul" on a post that needs a ride.
export function HaulAskForm({ postId, offer, horses }: { postId: string; offer: boolean; horses: MyHorse[] }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(sendRequestAction, null);
  const [open, setOpen] = useState(false);
  const id = useId();
  const label = offer ? "Offer to haul" : "Ask for a space";
  if (s?.ok) {
    return (
      <div className="grid gap-2">
        <Note result={s} />
        <Link href={`/travel/haul/requests#r-${s.id}`} className="inline-flex min-h-11 items-center font-semibold">See your requests</Link>
      </div>
    );
  }
  return (
    <div className="grid gap-2">
      <Button variant="primary" size="sm" className="justify-self-start" aria-expanded={open} onClick={() => setOpen(!open)}>{label}</Button>
      {open && (
        <form action={run} onSubmit={onSubmit} className="grid gap-3">
          <input type="hidden" name="post" value={postId} />
          {offer ? (
            <>
              <Field label="Your price" htmlFor={`${id}price`} hint="In dollars. Use 0 if it's free."><TextInput id={`${id}price`} name="price" inputMode="decimal" required aria-describedby={`${id}price-hint`} /></Field>
              <Field label="How many horses (optional)" htmlFor={`${id}count`}><TextInput id={`${id}count`} name="count" type="number" inputMode="numeric" min={1} max={HAUL_MAX.horses} /></Field>
            </>
          ) : (
            <>
              <HaulAskHorses horses={horses} prefix={id} />
              <Field label="Pick up at (optional)" htmlFor={`${id}pickup`}><TextInput id={`${id}pickup`} name="pickup" maxLength={HAUL_MAX.place} /></Field>
              <Field label="Drop off at (optional)" htmlFor={`${id}dropoff`}><TextInput id={`${id}dropoff`} name="dropoff" maxLength={HAUL_MAX.place} /></Field>
            </>
          )}
          <Field label="Message (optional)" htmlFor={`${id}message`}><TextArea id={`${id}message`} name="message" maxLength={HAUL_MAX.message} /></Field>
          <Note result={s} />
          <Submit pending={pending} busy="Sending…" icon="send" className="justify-self-start">Send request</Submit>
        </form>
      )}
    </div>
  );
}
