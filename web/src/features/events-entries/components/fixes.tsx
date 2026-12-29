import { EventForm } from "@/components/events/event-form";
import { when } from "@/lib/events-core";
import { agreeAction } from "../actions/agree";
import { decideAction } from "../actions/decide";
import { fixLabel } from "../config/fix-fields";
import type { Edit } from "../data/event-more";
import { FixForm } from "./fix-form";
import { Section } from "./section";

const said = (e: { field: string }, v: string | null, tz: string) => (e.field === "cancelled" ? "It's cancelled" : v == null ? "not posted" : e.field.endsWith("_at") ? when(v, tz) : v);

/** Open corrections: the person who runs the event takes or turns down each one; other members can agree. */
export function EditRows({ rows, tz, named }: { rows: Edit[]; tz: string; named?: boolean }) {
  return (
    <ul className="grid gap-2">
      {rows.map((e) => (
        <li key={e.id} className="grid gap-2 rounded-[14px] border border-line bg-card p-4">
          {named && <a href={`/events/${e.event_slug}`} className="font-semibold text-teal-dark underline underline-offset-4">{e.event_name}</a>}
          <p><strong>{fixLabel(e.field)}: </strong>{e.field === "report" ? e.note : <>{said(e, e.value, tz)}{e.field !== "cancelled" && <span className="text-muted"> (now {said(e, e.now_value, tz)})</span>}</>}</p>
          {e.note && e.field !== "report" && <p className="text-[15px]">{e.note}</p>}
          <p className="text-[14.5px] text-muted">{e.mine ? "Sent by you" : "Sent by a member"}{e.votes > 0 ? ` · ${e.votes} ${e.votes === 1 ? "member agrees" : "members agree"}` : ""}</p>
          <div className="flex flex-wrap gap-2">
            {e.can_decide ? <>
              <EventForm action={decideAction} hidden={{ slug: e.event_slug, id: e.id, take: "1" }} inline size="sm" submit={e.field === "report" ? "Done" : "Take it"} />
              <EventForm action={decideAction} hidden={{ slug: e.event_slug, id: e.id, take: "0" }} inline size="sm" variant="ghost" submit="Turn down" />
            </> : !e.mine && !e.voted && <EventForm action={agreeAction} hidden={{ slug: e.event_slug, id: e.id }} inline size="sm" variant="secondary" submit="I agree" />}
          </div>
        </li>
      ))}
    </ul>
  );
}
export function Fixes({ event, rows, tz }: { event: { id: string; slug: string }; rows: Edit[]; tz: string }) {
  return (
    <Section id="fix" title="Something wrong here?" sub="Send the right date, place or time. The organizer decides. On an event listed from another site, it changes once enough members agree.">
      {rows.length > 0 && <EditRows rows={rows} tz={tz} />}
      <details className="rounded-[14px] border border-line bg-card px-4 py-1"><summary className="flex min-h-12 cursor-pointer items-center font-semibold">Fix or report this event</summary><div className="pb-3"><FixForm event={event} tz={tz} /></div></details>
    </Section>
  );
}
