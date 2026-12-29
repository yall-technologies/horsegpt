import { Field, Select, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { giveBackNumbersAction } from "../actions/day-give-back-numbers";
import { cardClass } from "./section";

export function BackNumbersForm({ eventId }: { eventId: string }) {
  return (
    <div className={cardClass}>
      <h2 className="text-[19px]">Give back numbers</h2>
      <p className="text-[15.5px] text-muted">Everyone without a number gets one. Numbers already given stay.</p>
      <OfficeForm action={giveBackNumbersAction} hidden={{ event: eventId }} submit="Give numbers" inline reset={false} label="Give back numbers">
        <Field label="One number for" htmlFor="bn-by" className="min-w-[10rem]">
          <Select id="bn-by" name="by" defaultValue="rider"><option value="rider">Each rider</option><option value="horse">Each horse</option></Select>
        </Field>
        <Field label="Start at" htmlFor="bn-start" className="w-28"><TextInput id="bn-start" name="start" required inputMode="numeric" defaultValue="1" maxLength={6} /></Field>
      </OfficeForm>
    </div>
  );
}
