"use client";
import Link from "next/link";
import { useState } from "react";
import { createTripAction, type FormResult } from "@/app/(app)/travel/actions";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { Button } from "@/components/ui";
import { US_STATES } from "@/lib/travel/states";
import { Note, Submit, useKeepForm } from "./ui";

// Plan a trip: name, dates, from and to states, destination, horses, trailer, notes.
export function TripForm({ horses, trailers, today }: { horses: { id: string; name: string }[]; trailers: { id: string; name: string }[]; today: string }) {
  const { state: s, run, onSubmit, pending } = useKeepForm<FormResult>(createTripAction, null);
  const [toCount, setToCount] = useState(1);
  const [trailer, setTrailer] = useState("");
  const stateOptions = US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>);
  return (
    <form action={run} onSubmit={onSubmit} className="grid gap-4">
      <Field label="Trip name" htmlFor="title" hint="For example: Fort Worth futurity, or Trail ride at the lake">
        <TextInput id="title" name="title" required maxLength={120} aria-describedby="title-hint" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Leave on" htmlFor="leave"><TextInput id="leave" name="leave" type="date" required min={today} /></Field>
        <Field label="Home on (optional)" htmlFor="return"><TextInput id="return" name="return" type="date" min={today} /></Field>
      </div>
      <Field label="Leaving from (state)" htmlFor="from">
        <Select id="from" name="from" defaultValue=""><option value="">Pick a state</option>{stateOptions}</Select>
      </Field>
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Going to (states you&rsquo;ll drive into)</legend>
        {Array.from({ length: toCount }, (_, i) => (
          <div key={i} className="field">
            <label htmlFor={`to-${i}`} className="sr-only">{`State ${i + 1}`}</label>
            <Select id={`to-${i}`} name="to" defaultValue=""><option value="">{i === 0 ? "Pick a state" : "Pick another state"}</option>{stateOptions}</Select>
          </div>
        ))}
        {toCount < 8 && <Button variant="ghost" size="sm" icon="plus" className="justify-self-start" onClick={() => setToCount((n) => n + 1)}>Add another state</Button>}
      </fieldset>
      <Field label="Where you're going (optional)" htmlFor="destination" hint="The show, ranch or town.">
        <TextInput id="destination" name="destination" maxLength={200} aria-describedby="destination-hint" />
      </Field>
      <fieldset className="grid gap-2">
        <legend className="mb-1 font-semibold">Horses going</legend>
        {horses.length === 0 ? (
          <p className="text-muted">No horses on your list yet. You can still plan the trip. <Link href="/horses">Add a horse</Link></p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {horses.map((h) => (
              <li key={h.id}>
                <label className="flex min-h-12 items-center gap-3 rounded-[12px] border border-line bg-card px-3">
                  <input type="checkbox" name="horse" value={h.id} className="h-5 w-5 accent-[var(--color-teal)]" />
                  <span className="long-text">{h.name}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </fieldset>
      <Field label="Trailer (optional)" htmlFor="trailer">
        <Select id="trailer" name="trailer" value={trailer} onChange={(e) => setTrailer(e.target.value)}>
          <option value="">No trailer picked</option>
          {trailers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          <option value="new">Add a trailer…</option>
        </Select>
      </Field>
      {trailer === "new" && (
        <Field label="New trailer name" htmlFor="trailerName" hint="It's saved with your equipment for next time.">
          <TextInput id="trailerName" name="trailerName" maxLength={120} required aria-describedby="trailerName-hint" />
        </Field>
      )}
      <Field label="Notes (optional)" htmlFor="notes"><TextArea id="notes" name="notes" maxLength={2000} /></Field>
      <Note result={s} />
      <Submit pending={pending} busy="Saving…" icon="check" className="justify-self-start">Save trip</Submit>
    </form>
  );
}
