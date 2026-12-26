import { NO_TIME, money } from "@/lib/producer-core";
import { Field, Select, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { correctResult } from "../actions/sheet-correct";
import { summaryClass } from "./section";

export type CorrectResultProps = {
  resultId: string; eventId?: string | null; rider: string | null; horse: string | null; time: string | null;
  place: number | null; moneyCents: number | string | null; noTimeCode: string | null;
};

/** Fix one result. Show it only to the event's owner, secretary or scorer. */
export function CorrectResult({ resultId, eventId, rider, horse, time, place, moneyCents, noTimeCode }: CorrectResultProps) {
  const who = [rider, horse].filter(Boolean).join(", ") || "this run";
  const f = (k: string) => `fix-${k}-${resultId}`;
  return (
    <details>
      <summary className={summaryClass}>Fix this result<span className="sr-only">: {who}</span></summary>
      <p className="mb-2 text-[15px] text-muted">Change only what is wrong. Leave the other boxes empty. The old result is kept as history.</p>
      <OfficeForm action={correctResult} hidden={{ result: resultId, ...(eventId ? { event: eventId } : {}) }} submit={<>Save the fix<span className="sr-only">: {who}</span></>} label={`Fix the result for ${who}`}>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Time" htmlFor={f("time")} hint={`Now: ${noTimeCode ? "no time" : time ?? "none"}`}><TextInput id={f("time")} name="time" inputMode="decimal" aria-describedby={`${f("time")}-hint`} /></Field>
          <Field label="No-time reason" htmlFor={f("code")} hint={`Now: ${NO_TIME.find(([k]) => k === noTimeCode)?.[1] ?? noTimeCode ?? "none"}`}>
            <Select id={f("code")} name="code" defaultValue="" aria-describedby={`${f("code")}-hint`}>
              <option value="">Keep as it is</option>
              {NO_TIME.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </Select>
          </Field>
          <Field label="Place" htmlFor={f("place")} hint={`Now: ${place ?? "none"}`}><TextInput id={f("place")} name="place" inputMode="numeric" aria-describedby={`${f("place")}-hint`} /></Field>
          <Field label="Money won, in dollars" htmlFor={f("money")} hint={`Now: ${money(moneyCents)}`}><TextInput id={f("money")} name="money" inputMode="decimal" aria-describedby={`${f("money")}-hint`} /></Field>
          <Field label="Rider name" htmlFor={f("rider")} hint={`Now: ${rider ?? "none"}`}><TextInput id={f("rider")} name="rider" maxLength={120} aria-describedby={`${f("rider")}-hint`} /></Field>
          <Field label="If you change the rider name" htmlFor={f("who")} hint="A spelling fix is made in every class of this show.">
            <Select id={f("who")} name="who" defaultValue="same" aria-describedby={`${f("who")}-hint`}>
              <option value="same">Same person, spelled right</option>
              <option value="other">Someone else rode</option>
            </Select>
          </Field>
          <Field label="Horse name" htmlFor={f("horse")} hint={`Now: ${horse ?? "none"}`}><TextInput id={f("horse")} name="horse" maxLength={120} aria-describedby={`${f("horse")}-hint`} /></Field>
        </div>
      </OfficeForm>
    </details>
  );
}
