import { ClassRuleFields } from "@features/events-entries";
import { ClassPayoutFields } from "@features/producer-office/server";
import { Field, Select, TextInput } from "@/components/care/fields";
import { CLASS_KINDS, localInput } from "@/lib/producer-core";
import type { Klass } from "@/lib/data/producer";

const dollars = (c: number | null | undefined) => (c ? String(c / 100) : "");

// Class fields: name, type (sets 1D-6D), fees, added money, payback, places paid, D split, start time.
export function ClassFields({ k, tz, p, registries }: { k?: Klass; tz: string; p: string; registries: string[] }) {
  return (
    <div className="grid gap-3">
      <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr]">
        <Field label="Class name" htmlFor={`${p}-name`}><TextInput id={`${p}-name`} name="name" required maxLength={120} defaultValue={k?.name} placeholder="Open 4D" /></Field>
        <Field label="Type" htmlFor={`${p}-kind`}>
          <Select id={`${p}-kind`} name="kind" defaultValue={k?.kind ?? "4d"}>{CLASS_KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
        </Field>
        <Field label="Discipline" htmlFor={`${p}-disc`}><TextInput id={`${p}-disc`} name="discipline" maxLength={60} defaultValue={k?.discipline ?? "Barrel racing"} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Field label="Entry fee ($)" htmlFor={`${p}-fee`}><TextInput id={`${p}-fee`} name="fee" inputMode="decimal" required={!k?.rides_on} defaultValue={dollars(k?.entry_fee_cents)} /></Field>
        <Field label="Office charge ($)" htmlFor={`${p}-office`}><TextInput id={`${p}-office`} name="office_fee" inputMode="decimal" defaultValue={dollars(k?.office_fee_cents)} placeholder="0" /></Field>
        <Field label="Added money ($)" htmlFor={`${p}-added`}><TextInput id={`${p}-added`} name="added" inputMode="decimal" defaultValue={dollars(k?.added_money_cents)} placeholder="0" /></Field>
        <Field label="Payback (%)" htmlFor={`${p}-payback`}><TextInput id={`${p}-payback`} name="payback" inputMode="decimal" defaultValue={k?.payback_pct?.toString() ?? ""} placeholder="100" /></Field>
      </div>
      <div className="grid grid-cols-2 items-start gap-3 md:grid-cols-5">
        <Field label="Places paid per division (optional)" htmlFor={`${p}-places`} hint="Empty: the payout rule picks by entries."><TextInput id={`${p}-places`} name="places" inputMode="numeric" defaultValue={k?.places_paid?.toString() ?? ""} aria-describedby={`${p}-places-hint`} /></Field>
        <Field label="Division split (seconds)" htmlFor={`${p}-split`}><TextInput id={`${p}-split`} name="d_split" inputMode="decimal" defaultValue={k?.d_split?.toString() ?? "0.5"} /></Field>
        <Field label="Horses per rider (optional)" htmlFor={`${p}-max`}><TextInput id={`${p}-max`} name="max_horses" inputMode="numeric" defaultValue={k?.max_horses_per_rider?.toString() ?? ""} /></Field>
        <Field label="Starts" htmlFor={`${p}-start`} className="col-span-2 min-w-0"><TextInput id={`${p}-start`} name="starts_at" type="datetime-local" defaultValue={localInput(k?.starts_at, tz)} /></Field>
      </div>
      <ClassPayoutFields k={k} p={p} />
      <ClassRuleFields k={k} p={p} registries={registries} />
      <label className="flex min-h-12 items-start gap-3">
        <input type="checkbox" name="show" defaultChecked={k?.show_on_horsegpt ?? true} className="mt-1 h-5 w-5 shrink-0" />
        <span>Show this class&apos;s live board and results to HorseGPT members</span>
      </label>
    </div>
  );
}
