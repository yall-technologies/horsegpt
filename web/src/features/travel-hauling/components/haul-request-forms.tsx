"use client";
import { useId } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { haulReviewAction } from "../actions/haul-review";
import { haulToTripAction } from "../actions/haul-to-trip";
import { quoteHaulAction } from "../actions/quote-haul";
import type { FormResult } from "../domain/form";
import { HAUL_MAX, REVIEW_MAX } from "./haul-limits";
import { StarsInput } from "./stars";

export function HaulQuoteForm({ requestId, again }: { requestId: string; again: boolean }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(quoteHaulAction, null);
  const id = useId();
  return (
    <form action={run} onSubmit={onSubmit} className="grid gap-3">
      <input type="hidden" name="request" value={requestId} />
      <Field label={again ? "New price" : "Your price"} htmlFor={`${id}p`} hint="In dollars, for the whole haul. Use 0 if it's free."><TextInput id={`${id}p`} name="price" inputMode="decimal" required aria-describedby={`${id}p-hint`} /></Field>
      <Field label="What it covers (optional)" htmlFor={`${id}n`}><TextInput id={`${id}n`} name="note" maxLength={HAUL_MAX.quoteNote} /></Field>
      <Note result={s} />
      <Submit pending={pending} busy="Sending…" icon="send" className="justify-self-start">Send price</Submit>
    </form>
  );
}

export function HaulToTripForm({ requestId, trips }: { requestId: string; trips: { id: string; label: string }[] }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(haulToTripAction, null);
  const id = useId();
  return (
    <form action={run} onSubmit={onSubmit} className="grid gap-2">
      <input type="hidden" name="request" value={requestId} />
      <Field label="Put it on one of your trips" htmlFor={id} hint="Their horses join your list, and they can follow the trip."><Select id={id} name="trip" aria-describedby={`${id}-hint`}>{trips.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select></Field>
      <Note result={s} />
      <Submit pending={pending} busy="Adding…" variant="secondary" icon="plus" className="justify-self-start">Add to trip</Submit>
    </form>
  );
}

export function HaulReviewForm({ requestId, name }: { requestId: string; name: string }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(haulReviewAction, null);
  const id = useId();
  return (
    <details>
      <summary className="min-h-11 cursor-pointer content-center font-semibold text-teal">Review {name}</summary>
      <form action={run} onSubmit={onSubmit} className="grid gap-3 pt-1">
        <input type="hidden" name="request" value={requestId} />
        <StarsInput />
        <Field label="How did it go? (optional)" htmlFor={id}><TextArea id={id} name="body" maxLength={REVIEW_MAX} /></Field>
        <Note result={s} />
        <Submit pending={pending} busy="Posting…" icon="check" className="justify-self-start">Post review</Submit>
      </form>
    </details>
  );
}
