"use client";
import { useActionState, useId } from "react";
import { saveNomination, type NominateState } from "@/app/(app)/incentives/check/actions";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icons";
import { Field, Select, TextInput } from "@/components/care/fields";

// "Save a nomination record" under a verdict: the member's own record (program, year, paid) on their horse.
export function NominateForm({ animalId, horse, program, year, saved }: { animalId: string; horse: string; program: string; year: number | null; saved: boolean }) {
  const [s, action, pending] = useActionState<NominateState, FormData>(saveNomination, {});
  const id = useId();
  if (s.ok || saved) {
    return (
      <p role="status" className="flex items-start gap-2 rounded-[12px] border border-[#B9D8BF] bg-ok-soft px-3.5 py-2.5 text-[15px]">
        <Icon name="check" className="mt-0.5 shrink-0 text-ok" />
        <span>{s.message ?? `${program} is saved in ${horse}'s records.`}</span>
      </p>
    );
  }
  return (
    <details className="rounded-[12px] border border-line bg-side">
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-3.5 font-semibold text-teal-dark"><Icon name="plus" size={18} />Save a nomination record</summary>
      <form action={action} className="grid gap-3 px-3.5 pb-3.5 pt-1">
        <input type="hidden" name="animal_id" value={animalId} />
        <input type="hidden" name="program_name" value={program} />
        <p className="text-[15px]">Keeps a note on {horse} that you nominated for {program}. It doesn&apos;t send anything to the program: nominate and pay with them directly.</p>
        {s.error && <p role="alert" className="error-box">{s.error}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nomination year" htmlFor={`${id}-y`}>
            <TextInput id={`${id}-y`} name="year" inputMode="numeric" pattern="[0-9]{4}" required defaultValue={year ?? ""} />
          </Field>
          <Field label="Paid" htmlFor={`${id}-p`}>
            <Select id={`${id}-p`} name="paid_status" defaultValue="unpaid">
              <option value="unpaid">Not paid yet</option>
              <option value="partial">Partly paid</option>
              <option value="paid">Paid</option>
              <option value="not_needed">No fee needed</option>
            </Select>
          </Field>
        </div>
        <Button type="submit" variant="primary" disabled={pending} className="w-full sm:w-auto sm:justify-self-start">{pending ? "Saving…" : "Save nomination"}</Button>
      </form>
    </details>
  );
}
