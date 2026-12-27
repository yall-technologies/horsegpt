"use client";
import { useId, useState } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { useSubmit } from "@/components/health/use-submit";
import { Note } from "@/components/riding/dialog";
import { Button } from "@core/ui/button";
import { saveTrip } from "../actions/save-trip";
import type { HorseChoice } from "../domain/book";
import { rateOn, type Rate } from "../domain/mileage-rates";
import { HorsePicks } from "./horse-picks";

/** One trip. The rate fills in for the day picked and can still be changed. */
export function MileageForm({ book, horses, rates, today }: { book: string; horses: HorseChoice[]; rates: Rate[]; today: string }) {
  const id = useId();
  const rateFor = (day: string) => String(rateOn(rates, day) ?? "");
  const [rate, setRate] = useState(() => rateFor(today));
  const { result, pending, onSubmit } = useSubmit(saveTrip, () => setRate(rateFor(today)));
  return (
    <form onSubmit={onSubmit} className="grid gap-4" aria-label="Log a trip">
      <input type="hidden" name="book" value={book} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Day" htmlFor={`${id}-d`}><TextInput id={`${id}-d`} name="date" type="date" defaultValue={today} max={today} required onChange={(e) => setRate(rateFor(e.target.value))} /></Field>
        <Field label="Miles driven" htmlFor={`${id}-m`} hint="The whole trip, there and back."><TextInput id={`${id}-m`} name="miles" inputMode="decimal" required autoComplete="off" /></Field>
        <Field label="Cents a mile" htmlFor={`${id}-r`} hint="The IRS business rate for that day. You can change it."><TextInput id={`${id}-r`} name="rate" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} autoComplete="off" /></Field>
        <Field label="Where to" htmlFor={`${id}-w`} hint="Optional: the show, vet or clinic"><TextInput id={`${id}-w`} name="route" maxLength={120} autoComplete="off" /></Field>
      </div>
      <HorsePicks horses={horses} legend="Which horses rode along?" />
      <div><Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving..." : "Save trip"}</Button></div>
      <Note r={result} />
    </form>
  );
}
