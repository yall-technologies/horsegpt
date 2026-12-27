"use client";
import { useId, useState } from "react";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { addStopToTripAction } from "../actions/add-stop-to-trip";
import { stopFixAction } from "../actions/stop-fix";
import { stopReviewAction } from "../actions/stop-review";
import type { FormResult } from "../domain/form";
import { FIX_FIELDS, pairs } from "../domain/words";
import { REVIEW_MAX } from "./haul-limits";
import { StarsInput } from "./stars";

const FIX_MAX = 1000;

export function StopReviewForm({ stopId, mine }: { stopId: string; mine?: { stars: number; body: string | null } }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(stopReviewAction, null);
  const id = useId();
  return (
    <form action={run} onSubmit={onSubmit} className="grid gap-3">
      <input type="hidden" name="stop" value={stopId} />
      <StarsInput value={mine?.stars} />
      <Field label="What should others know? (optional)" htmlFor={id}><TextArea id={id} name="body" maxLength={REVIEW_MAX} defaultValue={mine?.body ?? ""} /></Field>
      <Note result={s} />
      <Submit pending={pending} busy="Posting…" icon="check" className="justify-self-start">{mine ? "Save my review" : "Post review"}</Submit>
    </form>
  );
}

export function StopFixForm({ stopId }: { stopId: string }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(stopFixAction, null);
  const [field, setField] = useState("phone");
  const id = useId();
  return (
    <details className="rounded-[16px] border border-line bg-card px-4 py-1">
      <summary className="min-h-12 cursor-pointer content-center font-semibold">Something wrong here?</summary>
      <form action={run} onSubmit={onSubmit} className="grid gap-3 py-2">
        <input type="hidden" name="stop" value={stopId} />
        <Field label="What needs fixing" htmlFor={`${id}f`}><Select id={`${id}f`} name="field" value={field} onChange={(e) => setField(e.target.value)}>{pairs(FIX_FIELDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</Select></Field>
        {field !== "closed" && <Field label="It should say" htmlFor={`${id}v`} hint={field === "website" ? "Starts with https://" : undefined}><TextInput id={`${id}v`} name="value" required maxLength={FIX_MAX} aria-describedby={field === "website" ? `${id}v-hint` : undefined} /></Field>}
        <Note result={s} />
        <Submit pending={pending} busy="Sending…" variant="secondary" icon="send" className="justify-self-start">Send correction</Submit>
      </form>
    </details>
  );
}

export function StopToTripForm({ stopId, trips, picked }: { stopId: string; trips: { id: string; label: string }[]; picked?: string }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(addStopToTripAction, null);
  const id = useId();
  return (
    <form action={run} onSubmit={onSubmit} className="grid gap-2">
      <input type="hidden" name="stop" value={stopId} />
      <Field label="Add to a trip" htmlFor={id}><Select id={id} name="trip" defaultValue={picked}>{trips.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</Select></Field>
      <Note result={s} />
      <Submit pending={pending} busy="Adding…" variant="secondary" icon="plus" className="justify-self-start">Add this stop</Submit>
    </form>
  );
}
