"use client";
import { useId, useState } from "react";
import { Field, TextInput } from "@/components/care/fields";
import { LinkPicker } from "@features/uploads-documents";
import type { LinkRef } from "@features/uploads-documents";

type Init = { riding_for?: string | null; rate_cents?: number | null; rate_per?: string | null; billable?: boolean };

/** Extra horses or places for a ride, and the "riding for someone" part: client, rate, billable. Posts: links, ridingFor, rate, ratePer, billable. */
export function RideExtras({ initial, links = [] }: { initial?: Init; links?: LinkRef[] }) {
  const id = useId();
  const [billable, setBillable] = useState(Boolean(initial?.billable));
  return (
    <div className="grid gap-4">
      <LinkPicker initial={links} label="Also link this ride to" hint="Optional. Add more horses, or a farm or business. Type a name; pick as many as you like." />
      <fieldset className="grid gap-3 rounded-[12px] border border-line p-3">
        <legend className="px-1 font-semibold">Riding for someone?</legend>
        <Field label="Who for" htmlFor={`${id}-for`} hint="Optional. A client's or owner's name.">
          <TextInput id={`${id}-for`} name="ridingFor" maxLength={120} defaultValue={initial?.riding_for ?? ""} autoComplete="off" aria-describedby={`${id}-for-hint`} />
        </Field>
        <label className="flex min-h-12 items-center gap-3 font-semibold"><input type="checkbox" name="billable" checked={billable} onChange={(e) => setBillable(e.target.checked)} className="h-6 w-6 accent-teal" />I can bill for this ride</label>
        {billable && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Rate ($)" htmlFor={`${id}-rate`}><TextInput id={`${id}-rate`} name="rate" inputMode="decimal" defaultValue={initial?.rate_cents != null ? (initial.rate_cents / 100).toFixed(2) : ""} autoComplete="off" /></Field>
            <Field label="Charged" htmlFor={`${id}-per`}>
              <select id={`${id}-per`} name="ratePer" defaultValue={initial?.rate_per ?? "ride"} className="input min-h-14 md:min-h-12 text-[16.5px] md:text-base"><option value="ride">Per ride</option><option value="hour">Per hour</option></select>
            </Field>
          </div>
        )}
      </fieldset>
    </div>
  );
}
