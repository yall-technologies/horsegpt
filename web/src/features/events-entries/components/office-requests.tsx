import { Field, TextInput } from "@/components/care/fields";
import { EventForm } from "@/components/events/event-form";
import { money } from "@/lib/events-core";
import { Badge } from "@core/ui/badge";
import { answerRequestAction } from "../actions/answer-request";
import { entryRequests, type EntryRequest } from "../data/requests";
import { isMoney, isOpen, officeAsk, statusTone, statusWords } from "../domain/requests";
import { Line, Section } from "./section";

/** What riders are asking the show office to change, open ones first. */
export async function OfficeRequests({ eventId }: { eventId: string }) {
  const { rows, failed } = await entryRequests(eventId);
  // a hand-over is not the office's business until the other person says yes
  const all = rows.filter((r) => !(r.kind === "pass" && r.status === "asked"));
  const open = all.filter((r) => isOpen(r.status)), decided = all.filter((r) => !isOpen(r.status));
  return (
    <Section id="requests" title="Requests from riders">
      {failed ? <p role="alert">The requests can&apos;t be read right now. Try again in a minute.</p>
        : !open.length ? <Line>Nobody is asking for anything right now.</Line>
        : <ul className="grid gap-2">{open.map((r) => <Ask key={r.id} r={r} eventId={eventId} />)}</ul>}
      {decided.length > 0 && (
        <details>
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">Answered ({decided.length})</summary>
          <ul className="mt-2 grid gap-2">{decided.map((r) => <Ask key={r.id} r={r} eventId={eventId} />)}</ul>
        </details>
      )}
    </Section>
  );
}

function Ask({ r, eventId }: { r: EntryRequest; eventId: string }) {
  const open = isOpen(r.status);
  return (
    <li className="grid gap-2 rounded-[14px] border border-line bg-card p-4">
      <div className="flex flex-wrap items-start gap-2">
        <p className="min-w-0 flex-1 font-semibold long-text">{officeAsk(r)}</p>
        <Badge tone={statusTone(r.status)}>{statusWords(r)}</Badge>
      </div>
      <p className="text-[15px] long-text">{r.class_name} · {open ? "Horse now" : "Horse"}: {r.horse_name ?? "not named"}{r.to_horse && open ? ` · New horse: ${r.to_horse}` : ""}{isMoney(r.kind) ? ` · ${money(r.amount_cents)}` : ""}</p>
      {r.reason && <p className="text-[15px] long-text">Reason: {r.reason}</p>}
      {r.answer && <p className="text-[15px] long-text">Your note: {r.answer}</p>}
      {open && r.kind === "refund" && <p className="text-[15px] text-muted">{r.by_card ? "Give the card payment back in your card account too." : "Saying yes writes a refund line in the money book."}</p>}
      {open && (
        <EventForm action={answerRequestAction} hidden={{ event: eventId, id: r.id }} variant="secondary" submit={<>Send answer<span className="sr-only">: {officeAsk(r)}, {r.class_name}</span></>}>
          <fieldset className="flex flex-wrap gap-x-6">
            <legend className="font-semibold">Your answer<span className="sr-only">: {officeAsk(r)}, {r.class_name}</span></legend>
            {[["1", "Yes"], ["0", "No"]].map(([v, words]) => <label key={v} className="flex min-h-11 items-center gap-2.5"><input type="radio" name="yes" value={v} required className="h-5 w-5 accent-teal" />{words}</label>)}
          </fieldset>
          <Field label="Note to the rider (optional)" htmlFor={`rn-${r.id}`}><TextInput id={`rn-${r.id}`} name="note" maxLength={500} /></Field>
        </EventForm>
      )}
    </li>
  );
}
