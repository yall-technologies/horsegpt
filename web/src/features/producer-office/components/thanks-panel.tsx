import { OfficeForm } from "@/components/producer/office-form";
import { readLiveFlag } from "@core/policy/live-flag";
import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import { hideThanks } from "../actions/thanks-hide";
import { thanksNotes } from "../data/thanks-notes";
import { Section, cardClass } from "./section";

/** Office: the thank-you notes, with hide and print. */
export async function ThanksPanel({ eventId }: { eventId: string }) {
  if (!(await readLiveFlag("producer_thanks"))) return null;
  const notes = await thanksNotes(eventId);
  return (
    <Section id="thank-you-notes" title="Thank-you notes" sub="Riders and guests can write one for a few days after the event.">
      {notes.failed ? <p role="alert">The notes can&apos;t be read right now.</p> : !notes.rows.length ? <p className="text-muted">No notes yet.</p> : (
        <>
          <ul className="grid gap-2">
            {notes.rows.map((n) => (
              <li key={n.id} className={cardClass}>
                <p className="long-text">{n.body}</p>
                <p className="flex flex-wrap items-center gap-2 text-[15px] text-muted">{n.who ?? "A member"}{n.hidden && <Badge>Hidden</Badge>}</p>
                <OfficeForm action={hideThanks} hidden={{ event: eventId, id: n.id, hide: n.hidden ? "0" : "1" }} variant="secondary" size="sm" reset={false} label={n.hidden ? "Show this note" : "Hide this note"}
                  submit={<>{n.hidden ? "Show" : "Hide"}<span className="sr-only">: {n.who}</span></>} />
              </li>
            ))}
          </ul>
          <p><ButtonLink href={`/print/thanks/${eventId}`} icon="doc">Print the notes</ButtonLink></p>
        </>
      )}
    </Section>
  );
}
