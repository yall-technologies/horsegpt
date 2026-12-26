import { ActionForm } from "@/components/breeding/action-form";
import { Section } from "@/components/breeding/bits";
import { Field, TextInput } from "@/components/care/fields";
import { METHODS, type StallionDetails } from "@/lib/data/breeding-types";
import { stallionDetailsAction } from "@/app/(app)/breeding/actions-ops";
import { CENTS } from "../config/limits";
import { DeskTick } from "./desk-tick";

export function DeskStanding({ stallion, d, year }: { stallion: string; d: StallionDetails | null; year: number }) {
  return (
    <Section id="stand-h" title="Fee and standing">
      <ActionForm action={stallionDetailsAction} submit="Save" hidden={{ stallion }} resetOnSave={false} variant="secondary">
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Stud fee (dollars)" htmlFor="sd-fee"><TextInput id="sd-fee" name="fee" inputMode="decimal" maxLength={12} defaultValue={d?.fee_cents != null ? String(d.fee_cents / CENTS) : ""} /></Field>
          <Field label="Fee year" htmlFor="sd-y"><TextInput id="sd-y" name="fee_year" inputMode="numeric" maxLength={4} defaultValue={String(d?.fee_year ?? year + 1)} /></Field>
          <Field label="Standing at" htmlFor="sd-st"><TextInput id="sd-st" name="station_name" maxLength={120} defaultValue={d?.station_name ?? ""} autoComplete="off" /></Field>
          <Field label="Season dates" htmlFor="sd-se"><TextInput id="sd-se" name="season" maxLength={60} defaultValue={d?.season ?? ""} placeholder="Feb 15 to Jul 1" /></Field>
          <Field label="Fee note" htmlFor="sd-n" className="md:col-span-2"><TextInput id="sd-n" name="fee_note" maxLength={300} defaultValue={d?.fee_note ?? ""} /></Field>
        </div>
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-[15px] font-semibold">Methods</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {METHODS.map(([k, label]) => <DeskTick key={k} name="methods" value={k} checked={d?.methods?.includes(k)}>{label}</DeskTick>)}
          </div>
        </fieldset>
        <DeskTick name="accepting" checked={d?.accepting_bookings ?? false}><span className="font-semibold">Taking bookings.</span> Members can find him in the stallion directory and send a request.</DeskTick>
        {d?.incentives?.length ? <p className="text-[15px] text-muted">Incentives on file: {d.incentives.join(", ")}.</p> : null}
      </ActionForm>
    </Section>
  );
}
