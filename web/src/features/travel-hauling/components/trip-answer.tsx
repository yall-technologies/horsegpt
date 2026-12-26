"use client";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { answerTripAction } from "../actions/trip-people";
import type { FormResult } from "../domain/form";

export function TripAnswer({ tripId }: { tripId: string }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(answerTripAction, null);
  return (
    <form action={run} onSubmit={onSubmit} className="grid gap-3">
      <input type="hidden" name="trip" value={tripId} />
      <div className="flex flex-wrap gap-2">
        <Submit name="yes" value="1" pending={pending} busy="Saving…" icon="check">Yes, I&rsquo;m in</Submit>
        <Submit name="yes" value="0" pending={pending} busy="Saving…" variant="secondary">No thanks</Submit>
      </div>
      <Note result={s} />
    </form>
  );
}
