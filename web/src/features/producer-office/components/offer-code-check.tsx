import { Field, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { readLiveFlag } from "@core/policy/live-flag";
import { markOfferUsed } from "../actions/offer-use";
import { Section } from "./section";

/** For anyone working the event: type the code a rider shows. Each code works once. */
export async function OfferCodeCheck({ eventId }: { eventId: string }) {
  if (!(await readLiveFlag("producer_sponsor_offers"))) return null;
  return (
    <Section id="offer-code" title="Check an offer code" sub="Type the code the rider shows. It gets marked used.">
      <OfficeForm action={markOfferUsed} hidden={{ event: eventId }} submit="Check code" label="Check an offer code">
        <Field label="Code" htmlFor="offer-code-in"><TextInput id="offer-code-in" name="code" required maxLength={12} autoComplete="off" autoCapitalize="characters" spellCheck={false} /></Field>
      </OfficeForm>
    </Section>
  );
}
