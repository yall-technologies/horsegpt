"use client";
import { useId } from "react";
import { addMileageAction } from "@/app/(app)/money/actions";
import { Field, TextInput } from "@/components/care/fields";
import { useSubmit } from "@/components/health/use-submit";
import { Note } from "@/components/riding/dialog";
import { Button } from "@/components/ui/button";
import { MILEAGE_RATE_CENTS_2026 } from "@/lib/schedule-f";

export function MileageForm({ horses, today }: { horses: { id: string; name: string }[]; today: string }) {
  const { result, pending, onSubmit } = useSubmit((fd) => addMileageAction(null, fd));
  const id = useId();
  return (
    <form onSubmit={onSubmit} className="grid gap-4" aria-label="Log a hauling trip">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Day" htmlFor={`${id}-d`}><TextInput id={`${id}-d`} name="date" type="date" defaultValue={today} max={today} required /></Field>
        <Field label="Miles driven" htmlFor={`${id}-m`} hint="The whole trip, there and back."><TextInput id={`${id}-m`} name="miles" inputMode="decimal" required autoComplete="off" /></Field>
        <Field label="Cents a mile" htmlFor={`${id}-r`} hint={`The IRS business rate for 2026 is ${MILEAGE_RATE_CENTS_2026} cents. Change it if the IRS changes it.`}><TextInput id={`${id}-r`} name="rate" inputMode="decimal" defaultValue={String(MILEAGE_RATE_CENTS_2026)} required /></Field>
        <Field label="Where to" htmlFor={`${id}-w`} hint="Optional: show, vet, clinic"><TextInput id={`${id}-w`} name="route" maxLength={200} autoComplete="off" /></Field>
      </div>
      {horses.length > 0 && (
        <fieldset className="min-w-0"><legend className="mb-1 font-semibold">Which horses rode along?</legend>
          <ul className="grid gap-2 sm:grid-cols-2">{horses.map((h) => (
            <li key={h.id}><label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-[12px] border border-line px-3 hover:bg-soft has-[:checked]:border-teal has-[:checked]:bg-teal-soft">
              <input type="checkbox" name="horse" value={h.id} className="h-6 w-6 accent-[#0B6E66]" /><span className="long-text min-w-0 flex-1 font-medium">{h.name}</span></label></li>))}</ul></fieldset>
      )}
      <div><Button type="submit" variant="primary" disabled={pending}>{pending ? "Saving..." : "Save trip"}</Button></div>
      <Note r={result} />
    </form>
  );
}
