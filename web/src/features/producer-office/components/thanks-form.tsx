import { Field, TextArea } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { saveThanks } from "../actions/thanks-save";
import { myThanks } from "../data/sponsor-public";
import { Section, cardClass } from "./section";

/** Public event page: shows only to people who were there, for a few days after. */
export async function ThanksForm({ eventId }: { eventId: string }) {
  const { can, body } = await myThanks(eventId);
  if (!can) return null;
  return (
    <Section id="thanks" title="Say thanks" sub="The show office can share your note and your name with sponsors and staff.">
      <div className={cardClass}>
        <OfficeForm action={saveThanks} hidden={{ event: eventId }} reset={false} submit={body ? "Save my note" : "Send my note"} label="Thank-you note">
          <Field label="Your note" htmlFor="thanks-body"><TextArea id="thanks-body" name="body" required minLength={3} maxLength={500} defaultValue={body} /></Field>
        </OfficeForm>
      </div>
    </Section>
  );
}
