import { Field, TextInput } from "@/components/care/fields";
import { EventForm } from "@/components/events/event-form";
import { dateRange } from "@/lib/events-core";
import { decideFindAction } from "../actions/decide-find";
import { waitingFinds } from "../data/finds";
import { webAddress } from "../domain/hand-off";
import { linkClass, Line } from "./section";

/** Staff: events the AI read about, to add or turn down. */
export async function FindsAdmin() {
  const r = await waitingFinds();
  if (r.failed) return <Line>These can&apos;t be read right now. Try again in a minute.</Line>;
  if (!r.rows.length) return <Line>Nothing waiting.</Line>;
  return (
    <ul className="grid gap-2">
      {r.rows.map((x) => {
        const url = webAddress(x.url);
        return (
          <li key={x.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-4 long-text">
            <p className="font-semibold">{x.name}</p>
            <p className="text-[15px] num">{dateRange(x.starts_on, null)} · {[x.venue, x.city, x.state].filter(Boolean).join(", ")}</p>
            <p className="text-[15px] text-muted num">{x.confidence}% sure · seen {x.times_seen} {x.times_seen === 1 ? "time" : "times"} · {x.found_by === "chat" ? "Found while answering a member" : "Found by the background finder"}</p>
            <blockquote className="border-l-4 border-line pl-3">{x.quote}</blockquote>
            {url && <a href={url} target="_blank" rel="noopener noreferrer" className={`${linkClass} inline-flex min-h-11 items-center`}>Open the source page<span className="sr-only"> for {x.name}</span></a>}
            <EventForm action={decideFindAction} hidden={{ id: x.id, yes: "1" }} size="sm" submit={<>Add it<span className="sr-only">: {x.name}</span></>}>
              <div className="grid gap-3 md:grid-cols-2">
                <Field label="Name" htmlFor={`fd-name-${x.id}`}><TextInput id={`fd-name-${x.id}`} name="name" maxLength={160} required defaultValue={x.name} /></Field>
                <Field label="First day" htmlFor={`fd-day-${x.id}`}><TextInput id={`fd-day-${x.id}`} name="starts_on" type="date" required defaultValue={x.starts_on} /></Field>
              </div>
            </EventForm>
            <EventForm action={decideFindAction} hidden={{ id: x.id, yes: "0" }} inline size="sm" variant="ghost" submit={<>Not an event<span className="sr-only">: {x.name}</span></>} />
          </li>
        );
      })}
    </ul>
  );
}
