import { Field, TextInput } from "@/components/care/fields";
import { EventForm } from "@/components/events/event-form";
import { Badge } from "@core/ui/badge";
import { readLiveFlag } from "@core/policy/live-flag";
import { answerRequestAction } from "../actions/answer-request";
import { entryRequests, type EntryRequest } from "../data/requests";
import type { CartHorse } from "../domain/entry-lines";
import { isOpen, myAsk, statusTone, statusWords } from "../domain/requests";
import { HorseFields } from "./horse-fields";

type Props = { eventId: string; slug: string; terms: string | null; horses: CartHorse[]; rider: string };

/** A member's requests about their entries, and entries someone wants to hand to them. */
export async function EntryRequests({ eventId, slug, terms, horses, rider }: Props) {
  if (!(await readLiveFlag("event_requests"))) return null;
  const { rows, failed } = await entryRequests(eventId);
  const mine = rows.filter((r) => r.mine || r.to_me);
  if (failed) return <p role="alert">Your requests can&apos;t be read right now. Try again in a minute.</p>;
  if (!mine.length) return null;
  return (
    <div className="grid gap-2">
      <h3>Requests</h3>
      <ul className="grid gap-2">
        {mine.map((r) => (r.to_me && r.status === "asked"
          ? <Offer key={r.id} r={r} slug={slug} terms={terms} horses={horses} rider={rider} />
          : <li key={r.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-4">
              <div className="flex flex-wrap items-start gap-2">
                <p className="min-w-0 flex-1 font-semibold long-text">{r.class_name} · {r.to_me ? `From ${r.from_name}` : myAsk(r)}</p>
                <Badge tone={statusTone(r.status)}>{statusWords(r)}</Badge>
              </div>
              {r.answer && <p className="text-[15px] long-text">The office said: {r.answer}</p>}
              {r.mine && isOpen(r.status) && <EventForm action={answerRequestAction} hidden={{ slug, id: r.id, yes: "0" }} inline size="sm" variant="ghost" submit={<>Take it back<span className="sr-only">: {r.class_name}, {myAsk(r)}</span></>} />}
            </li>
        ))}
      </ul>
    </div>
  );
}

function Offer({ r, slug, terms, horses, rider }: { r: EntryRequest } & Omit<Props, "eventId">) {
  const about = <span className="sr-only">: {r.class_name} from {r.from_name}</span>;
  return (
    <li className="grid gap-3 rounded-[14px] border border-gold-line bg-gold-soft p-4">
      <p className="font-semibold long-text">{r.from_name} wants to hand you {r.class_name}</p>
      {r.reason && <p className="text-[15px] long-text">Their note: {r.reason}</p>}
      <EventForm action={answerRequestAction} hidden={{ slug, id: r.id, yes: "1" }} submit={<>Take the entry{about}</>}>
        <div className="grid gap-3 md:grid-cols-3">
          <HorseFields id={`o-${r.id}`} horses={horses} rider={rider} />
          <Field label="Registration number (optional)" htmlFor={`og-${r.id}`}><TextInput id={`og-${r.id}`} name="reg_number" maxLength={60} autoComplete="off" /></Field>
          <Field label="Rider's age on show day" htmlFor={`oa-${r.id}`}><TextInput id={`oa-${r.id}`} name="rider_age" type="number" min={0} max={120} /></Field>
        </div>
        {terms && (
          <div className="grid gap-1">
            <details><summary className="inline-flex min-h-11 cursor-pointer items-center font-semibold">Read the entry rules</summary><p className="whitespace-pre-line long-text text-[15px]">{terms}</p></details>
            <label className="flex min-h-11 items-center gap-2.5"><input type="checkbox" name="agree" value="1" className="h-5 w-5 accent-teal" />I read the entry rules and agree</label>
          </div>
        )}
      </EventForm>
      <EventForm action={answerRequestAction} hidden={{ slug, id: r.id, yes: "0" }} inline size="sm" variant="ghost" submit={<>No thanks{about}</>} />
    </li>
  );
}
