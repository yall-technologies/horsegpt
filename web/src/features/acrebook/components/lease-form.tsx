import { Field as Box, Select, TextArea, TextInput } from "@/components/care/fields";
import { ActionForm } from "@/components/community/action-form";
import { box, dollarBox } from "@core/forms/show";
import { saveLease } from "../actions/save-lease";
import { FIELD, LEASE_USE, RENT_BASIS, RENT_EVERY, SIDE } from "../config/limits";
import type { Lease } from "../services/rows";

const options = (list: Record<string, string>) => Object.entries(list).map(([k, v]) => <option key={k} value={k}>{v}</option>);
export function LeaseForm({ parcel, l, today, renewDays }: { parcel: string; l?: Lease; today: string; renewDays: number }) {
  const at = l?.id ?? "new";
  return (
    <ActionForm action={saveLease} submit="Save lease" hidden={{ parcel_id: parcel, renew_was: box(l?.renew_by), ...(l ? { id: l.id } : {}) }} className="gap-4">
      <Box label="Which way" htmlFor={`side-${at}`}><Select id={`side-${at}`} name="side" defaultValue={l?.side ?? "out"}>{options(SIDE)}</Select></Box>
      <Box label="Person or business" htmlFor={`who-${at}`}><TextInput id={`who-${at}`} name="other_name" required maxLength={FIELD.line} defaultValue={l?.other_name} /></Box>
      <Box label="How to reach them" htmlFor={`reach-${at}`}><TextInput id={`reach-${at}`} name="other_contact" maxLength={FIELD.contact} defaultValue={box(l?.other_contact)} /></Box>
      <Box label="For" htmlFor={`use-${at}`}><Select id={`use-${at}`} name="lease_use" defaultValue={l?.lease_use ?? "grazing"}>{options(LEASE_USE)}</Select></Box>
      <div className="grid gap-4 sm:grid-cols-2">
        <Box label="Starts" htmlFor={`from-${at}`}><TextInput id={`from-${at}`} type="date" name="starts_on" required defaultValue={l?.starts_on ?? today} /></Box>
        <Box label="Ends" htmlFor={`to-${at}`} hint="Blank if it has no end."><TextInput id={`to-${at}`} type="date" name="ends_on" defaultValue={box(l?.ends_on)} /></Box>
        <Box label="Rent in dollars" htmlFor={`rent-${at}`}><TextInput id={`rent-${at}`} name="rent" inputMode="decimal" defaultValue={dollarBox(l?.rent_cents)} /></Box>
        <Box label="Paid" htmlFor={`every-${at}`}><Select id={`every-${at}`} name="rent_every" defaultValue={l?.rent_every ?? "year"}>{options(RENT_EVERY)}</Select></Box>
        <Box label="That price is" htmlFor={`basis-${at}`}><Select id={`basis-${at}`} name="rent_basis" defaultValue={l?.rent_basis ?? "flat"}>{options(RENT_BASIS)}</Select></Box>
        <Box label="How many acres or head" htmlFor={`units-${at}`} hint="Only for a price by the acre or the head."><TextInput id={`units-${at}`} name="units" inputMode="decimal" defaultValue={box(l?.units)} /></Box>
      </div>
      <Box label="Remind me about renewing" htmlFor={`renew-${at}`} hint={l ? "Blank means no reminder." : `Blank uses ${renewDays} days before it ends.`}><TextInput id={`renew-${at}`} type="date" name="renew_by" defaultValue={box(l?.renew_by)} /></Box>
      <Box label="What you agreed" htmlFor={`terms-${at}`} hint="Who fixes fence, who pays for water, how many head."><TextArea id={`terms-${at}`} name="terms" maxLength={FIELD.terms} defaultValue={box(l?.terms)} /></Box>
      {l && <label className="flex min-h-12 items-center gap-3"><input type="checkbox" name="ended" value="1" defaultChecked={l.status === "ended"} className="h-5 w-5" />This lease is over (takes away rent that isn&apos;t due yet)</label>}
    </ActionForm>
  );
}
