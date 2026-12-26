import Link from "next/link";
import { Field, Select, TextArea, TextInput } from "@/components/care/fields";
import { OfficeForm } from "@/components/producer/office-form";
import { money, eventDates } from "@/lib/producer-core";
import { US_STATES, isState } from "@core/config/states";
import { readLiveFlag } from "@core/policy/live-flag";
import { Button } from "@core/ui/button";
import { CopyButton } from "@core/ui/copy-button";
import { askToSponsor } from "../actions/sponsor-ask";
import { dropSponsorAsk } from "../actions/sponsor-ask-drop";
import { boardSpots, myAsks, type BoardSpot } from "../data/sponsor-board";
import { ASK_WORDS } from "../domain/sponsor-rules";
import { Section, cardClass, linkClass, summaryClass } from "./section";

/** For members on /sponsors: events looking for sponsors, and what you asked for. */
export async function SponsorBoard({ state }: { state?: string }) {
  if (!(await readLiveFlag("producer_sponsor_board"))) return null;
  const picked = state && isState(state) ? state : null;
  const [spots, mine] = await Promise.all([boardSpots(picked), myAsks()]);
  const events = new Map<string, BoardSpot[]>();
  for (const s of spots.rows) events.set(s.event_id, [...(events.get(s.event_id) ?? []), s]);
  return (
    <>
      <Section id="looking" title="Events looking for sponsors" sub="No money moves in the app. You pay the show office yourself.">
        <form action="/sponsors#looking" className="flex flex-wrap items-end gap-2">
          <Field label="State" htmlFor="sb-state" className="min-w-0 flex-1">
            <Select id="sb-state" name="state" defaultValue={picked ?? ""}><option value="">All states</option>{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</Select>
          </Field>
          <Button type="submit">Show</Button>
        </form>
        {spots.failed ? <p role="alert">The list can&apos;t be read right now. Try again in a minute.</p> : !events.size ? <p className="text-muted">No events are looking for sponsors here right now.</p> : (
          <ul className="grid gap-3">
            {[...events.values()].map((rows) => <EventCard key={rows[0]!.event_id} rows={rows} />)}
          </ul>
        )}
      </Section>
      {mine.rows.length > 0 && (
        <Section id="my-asks" title="What you asked for">
          <ul className="grid gap-2">
            {mine.rows.map((a) => (
              <li key={a.id} className={cardClass}>
                <p className="long-text"><strong>{a.sponsor_slots?.title}</strong> · {a.business_name}</p>
                {a.sponsor_slots?.events && <p><Link href={`/events/${a.sponsor_slots.events.slug}`} className={linkClass}>{a.sponsor_slots.events.name}</Link></p>}
                <p className="text-[15.5px]">{ASK_WORDS[a.status]}</p>
                {a.status === "open" && <OfficeForm action={dropSponsorAsk} hidden={{ id: a.id }} variant="ghost" size="sm" reset={false} label={`Take back ${a.sponsor_slots?.title ?? ""}`} submit={<>Take it back<span className="sr-only">: {a.sponsor_slots?.title}</span></>} />}
              </li>
            ))}
          </ul>
        </Section>
      )}
    </>
  );
}

function EventCard({ rows }: { rows: BoardSpot[] }) {
  const e = rows[0]!;
  return (
    <li className={cardClass}>
      <h3 className="text-[17px] long-text"><Link href={`/events/${e.slug}`} className={linkClass}>{e.event_name}</Link></h3>
      <p className="text-[15.5px] text-muted">{[eventDates(e.starts_on, null), [e.city, e.state].filter(Boolean).join(", ")].filter(Boolean).join(" · ")}</p>
      <div role="group" aria-label={e.event_name} className="grid"><CopyButton path={`/events/${e.slug}`} label="Copy link" /></div>
      <ul className="grid gap-2">
        {rows.map((s) => (
          <li key={s.slot_id} className="grid gap-1 border-t border-line pt-2">
            <p className="long-text"><strong>{s.title}</strong> · {s.kind}{Number(s.price_cents) ? ` · ${money(s.price_cents)}` : ""}</p>
            {s.details && <p className="text-[15.5px] long-text">{s.details}</p>}
            {s.my_status && s.my_status !== "withdrawn" ? <p className="text-[15.5px] font-semibold">{ASK_WORDS[s.my_status]}</p> : (
              <details>
                <summary className={summaryClass}>Ask to sponsor<span className="sr-only">: {s.title}, {e.event_name}</span></summary>
                <OfficeForm action={askToSponsor} hidden={{ slot: s.slot_id }} submit="Send to the show office" label={`Ask to sponsor ${s.title}`}>
                  <p className="text-[15.5px]">A grown-up has to send this.</p>
                  <Field label="Business name" htmlFor={`a-${s.slot_id}-b`}><TextInput id={`a-${s.slot_id}-b`} name="business" required maxLength={120} /></Field>
                  <Field label="Website (optional)" htmlFor={`a-${s.slot_id}-w`}><TextInput id={`a-${s.slot_id}-w`} name="website" type="url" inputMode="url" placeholder="https://" /></Field>
                  <Field label="Note (optional)" htmlFor={`a-${s.slot_id}-n`}><TextArea id={`a-${s.slot_id}-n`} name="note" maxLength={500} /></Field>
                </OfficeForm>
              </details>
            )}
          </li>
        ))}
      </ul>
    </li>
  );
}
