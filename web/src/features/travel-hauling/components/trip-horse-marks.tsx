"use client";
import { Note, Submit, useKeepForm } from "@/components/travel/ui";
import { markHorseAction } from "../actions/trip-horses";
import type { FormResult } from "../domain/form";

const MARKS = [["loaded", "Mark loaded"], ["delivered", "Mark delivered"], ["listed", "Not loaded"]] as const;

export function TripHorseMarks({ tripId, rowId, animalId, name, status }: { tripId: string; rowId: string | null; animalId: string | null; name: string; status: string }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(markHorseAction, null);
  return (
    <form action={run} onSubmit={onSubmit} className="grid gap-2">
      <input type="hidden" name="trip" value={tripId} />
      {rowId && <input type="hidden" name="row" value={rowId} />}
      {animalId && <input type="hidden" name="animal" value={animalId} />}
      <input type="hidden" name="name" value={name} />
      <div className="flex flex-wrap gap-2">
        {MARKS.filter(([v]) => v !== status).map(([v, l]) => (
          <Submit key={v} name="status" value={v} pending={pending} busy="Saving…" variant="secondary">{l}<span className="sr-only">: {name}</span></Submit>
        ))}
      </div>
      <Note result={s} />
    </form>
  );
}
