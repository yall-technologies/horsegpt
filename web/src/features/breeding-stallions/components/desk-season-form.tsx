import { ActionForm } from "@/components/breeding/action-form";
import { Field, TextArea, TextInput } from "@/components/care/fields";
import { saveSeason } from "../actions/save-season";
import { CENTS, TEXT } from "../config/limits";
import type { Season } from "../domain/bookings-types";
import { DeskTick } from "./desk-tick";

const dollars = (cents: number | null | undefined) => (cents == null ? "" : String(cents / CENTS));

export function DeskSeasonForm({ stallion, season, year }: { stallion: string; season?: Season; year: number }) {
  const p = `se-${season?.id ?? "new"}`;
  const fields = [["fee", "Stud fee (dollars)", dollars(season?.fee_cents)], ["booking_fee", "Booking fee (dollars)", dollars(season?.booking_fee_cents)], ["chute_fee", "Chute fee (dollars)", dollars(season?.chute_fee_cents)]] as const;
  return (
    <ActionForm action={saveSeason} submit="Save season" hidden={{ stallion }} resetOnSave={!season}>
      <div className="grid gap-4 md:grid-cols-2">
        <Field label="Season year" htmlFor={`${p}-year`}><TextInput id={`${p}-year`} name="season_year" inputMode="numeric" maxLength={4} required defaultValue={season?.season_year ?? year} readOnly={Boolean(season)} /></Field>
        {fields.map(([name, label, value]) => (
          <Field key={name} label={label} htmlFor={`${p}-${name}`}><TextInput id={`${p}-${name}`} name={name} inputMode="decimal" maxLength={12} defaultValue={value} /></Field>
        ))}
        <Field label="Places (blank for no limit)" htmlFor={`${p}-places`}><TextInput id={`${p}-places`} name="places" inputMode="numeric" maxLength={5} defaultValue={season?.places ?? ""} /></Field>
      </div>
      <DeskTick name="live_foal" checked={season?.live_foal}>Live foal guarantee</DeskTick>
      <DeskTick name="is_open" checked={season?.is_open ?? true}>Open for bookings</DeskTick>
      <Field label="Note" htmlFor={`${p}-note`}><TextArea id={`${p}-note`} name="note" maxLength={TEXT.note} defaultValue={season?.note ?? ""} /></Field>
    </ActionForm>
  );
}
