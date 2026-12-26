import { liveText } from "@core/policy/live";
import { ButtonLink } from "@core/ui/button";
import { Field, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { publishSheet } from "../actions/sheet-publish";
import { takeBackSheet } from "../actions/sheet-take-back";
import type { Sheet } from "../data/sheet-read";
import { Line, Section, cardClass } from "./section";

const check = "mt-1 h-5 w-5 shrink-0 accent-[var(--color-teal)]";

/** Publish, take back, or send a new copy: only what fits the sheet as it stands now. */
export async function SheetActions({ sheet, mine, flagged, rows }: { sheet: Sheet; mine: boolean; flagged: number; rows: number }) {
  const open = sheet.status === "uploaded" || sheet.status === "confirmed";
  const signed = Boolean(sheet.rights_confirmed_at);
  const statement = open && !signed ? await liveText("producer_rights_statement") : "";
  const hidden = { upload: sheet.id };
  return (
    <>
      {open && rows > 0 && (
        <Section id="publish" title="Publish these results">
          {flagged > 0 ? <Line>Fix or remove the rows with problems before you publish.</Line>
            : !signed && !mine ? <Line>The person who added this sheet has to sign and publish it.</Line>
            : !signed && !statement ? <Line>The rights statement is blank. Ask the site admin to fill it in.</Line>
            : (
              <div className={cardClass}>
                {signed && <p>Signed by {sheet.rights_confirmed_name ?? "the office"}.</p>}
                <OfficeForm action={publishSheet} hidden={hidden} submit="Publish results" reset={false} label="Publish results">
                  {!signed && (
                    <>
                      <label className="flex min-h-11 items-start gap-3"><input type="checkbox" name="agree" required className={check} /><span>{statement}</span></label>
                      <Field label="Type your name to sign" htmlFor="sheet-name"><TextInput id="sheet-name" name="name" required maxLength={120} autoComplete="name" /></Field>
                    </>
                  )}
                </OfficeForm>
              </div>
            )}
          {sheet.event_id && flagged > 0 && <ButtonLink href={`/event/${sheet.event_id}/manage?tab=timing`} className="justify-self-start">Remove rows under Timing files</ButtonLink>}
        </Section>
      )}
      {sheet.status === "published" && (
        <Section id="takeback" title="Take these results back" sub="This hides them everywhere, and from the AI too. The sheet stays on file.">
          <OfficeForm action={takeBackSheet} hidden={hidden} submit="Take back results" variant="danger" reset={false} className={cardClass} label="Take back results">
            <Field label="Why are you taking them back?" htmlFor="sheet-reason"><TextInput id="sheet-reason" name="reason" required maxLength={500} /></Field>
            <label className="flex min-h-11 items-start gap-3"><input type="checkbox" name="sure" required className={check} /><span>Yes, hide these results.</span></label>
          </OfficeForm>
        </Section>
      )}
      {sheet.event_id && (
        <Section id="again" title="Send a corrected sheet" sub="A new sheet does not replace this one by itself. Take this one back first, so no run shows twice.">
          <ButtonLink href={`/add-results?how=csv&event=${sheet.event_id}`} className="justify-self-start">Send a corrected sheet</ButtonLink>
        </Section>
      )}
    </>
  );
}
