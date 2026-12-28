import { Field, TextArea, TextInput } from "@/components/care/fields";

export function DeskRecordFields({ today, p }: { today: string; p: string }) {
  return (
    <>
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Date" htmlFor={`${p}-r-on`}><TextInput id={`${p}-r-on`} name="on" type="date" max={today} defaultValue={today} /></Field>
        <Field label="Progressive motility (%)" htmlFor={`${p}-r-m`}><TextInput id={`${p}-r-m`} name="motility_pct" inputMode="numeric" maxLength={3} /></Field>
        <Field label="Concentration (million/mL)" htmlFor={`${p}-r-c`}><TextInput id={`${p}-r-c`} name="concentration" inputMode="decimal" maxLength={6} /></Field>
        <Field label="Volume (mL)" htmlFor={`${p}-r-v`}><TextInput id={`${p}-r-v`} name="volume_ml" inputMode="decimal" maxLength={6} /></Field>
        <Field label="Doses" htmlFor={`${p}-r-d`}><TextInput id={`${p}-r-d`} name="doses" inputMode="numeric" maxLength={3} /></Field>
      </div>
      <Field label="Notes" htmlFor={`${p}-r-n`}><TextArea id={`${p}-r-n`} name="notes" maxLength={1000} /></Field>
    </>
  );
}
