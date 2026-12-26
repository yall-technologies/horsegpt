import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { saveAsset } from "../actions/save-asset";
import { OWE_KINDS, OWN_KINDS, type Asset } from "../domain/assets";
import { HorseOptions } from "@/components/horses/horse-options";
import type { HorseChoice } from "../domain/book";
import { boxAmount } from "../domain/form";
import { SaveForm } from "./save-form";

/** Adds something owned or owed, or changes it. */
export function AssetForm({ book, horses, asset }: { book: string; horses: HorseChoice[]; asset?: Asset }) {
  const id = `a-${asset?.id ?? "new"}`;
  return (
    <SaveForm action={saveAsset} name={asset ? `Change ${asset.name}` : "Add something you own or owe"} label={asset ? "Save changes" : "Add it"}>
      <input type="hidden" name="book" value={book} />
      {asset && <input type="hidden" name="id" value={asset.id} />}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="What it is" htmlFor={`${id}-k`}>
          <Select id={`${id}-k`} name="kind" defaultValue={asset?.kind ?? "horse"}>
            <optgroup label="You own">{Object.entries(OWN_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</optgroup>
            <optgroup label="You owe">{Object.entries(OWE_KINDS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</optgroup>
          </Select>
        </Field>
        <Field label="Name" htmlFor={`${id}-n`} hint="Like Rowdy or Stock trailer. No account or card numbers."><TextInput id={`${id}-n`} name="name" maxLength={120} required defaultValue={asset?.name} autoComplete="off" /></Field>
        <Field label="Worth now, or still owed" htmlFor={`${id}-v`}><TextInput id={`${id}-v`} name="value" inputMode="decimal" required defaultValue={boxAmount(asset?.cents)} autoComplete="off" /></Field>
        {horses.length > 0 && (
          <Field label="Horse" htmlFor={`${id}-h`} hint="Only if it is one of your horses">
            <Select id={`${id}-h`} name="horse" defaultValue={asset?.animalId ?? ""}><option value="">No horse</option><HorseOptions horses={horses} /></Select>
          </Field>
        )}
        <Field label="What you paid" htmlFor={`${id}-c`} hint="Optional"><TextInput id={`${id}-c`} name="cost" inputMode="decimal" defaultValue={boxAmount(asset?.costCents)} autoComplete="off" /></Field>
        <Field label="Day you got it" htmlFor={`${id}-b`} hint="Optional"><TextInput id={`${id}-b`} name="bought" type="date" defaultValue={asset?.boughtOn ?? ""} /></Field>
        <Field label="Payment each month" htmlFor={`${id}-p`} hint="Optional, for a loan"><TextInput id={`${id}-p`} name="payment" inputMode="decimal" defaultValue={boxAmount(asset?.paymentCents)} autoComplete="off" /></Field>
        <Field label="Interest rate, percent" htmlFor={`${id}-r`} hint="Optional, for a loan"><TextInput id={`${id}-r`} name="rate" inputMode="decimal" defaultValue={asset?.ratePct ?? ""} autoComplete="off" /></Field>
      </div>
      <Field label="Notes" htmlFor={`${id}-t`} hint="Optional. No account or card numbers."><TextArea id={`${id}-t`} name="notes" maxLength={500} defaultValue={asset?.notes ?? ""} /></Field>
    </SaveForm>
  );
}
