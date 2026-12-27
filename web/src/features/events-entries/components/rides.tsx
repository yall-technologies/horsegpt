import type { ReactNode } from "react";
import Link from "next/link";
import { US_STATES } from "@core/config/states";
import { Badge } from "@core/ui/badge";
import { dateRange } from "@/lib/events-core";
import { Field, Select, TextInput } from "@/components/care/fields";
import { EventForm } from "@/components/events/event-form";
import { rideAction } from "../actions/ride";
import type { EventMore } from "../data/event-more";
import { linkClass, Section } from "./section";

/** What the page needs to draw the buttons that write to the person who posted a ride. */
export type RideContact = { postId: string; name: string; route: string; date: string; kind: "have_room" | "need_ride" };

// The page hands in the hauling board's own buttons. Importing them here would tie this app to Travel,
// and through Travel to Horse Health and back, which is an import loop.
export function Rides({ event, rides, contact }: { event: { id: string; slug: string; name: string; starts_on: string; state: string | null }; rides: EventMore["rides"]; contact: (ride: RideContact) => ReactNode }) {
  return (
    <Section id="rides" title="Rides and hauling" sub={<>Share a trailer to this event. Posts also show on the <Link href="/travel/haul" className={linkClass}>hauling board</Link>.</>}>
      {rides.length > 0 && (
        <ul className="grid gap-2 md:grid-cols-2">
          {rides.map((r) => {
            const from = [r.fromCity, r.fromState].filter(Boolean).join(", ");
            return (
              <li key={r.id} className="grid content-start gap-1.5 rounded-[14px] border border-line bg-card p-4">
                <p className="flex flex-wrap items-center gap-2"><Badge tone={r.kind === "have_room" ? "teal" : "warn"}>{r.kind === "have_room" ? "Has room" : "Needs a ride"}</Badge>{r.spaces ? <span className="text-[15px]">{r.spaces} {r.spaces === 1 ? "horse" : "horses"}</span> : null}</p>
                <p className="font-semibold">From {from}</p>
                <p className="text-[15px] text-muted">Leaving {dateRange(r.leaveOn, null)} · {r.mine ? "Your post" : r.authorName}</p>
                {r.notes && <p className="text-[15px] long-text">{r.notes}</p>}
                {!r.mine && contact({ postId: r.id, name: r.authorName, route: `${from} to ${event.name}`, date: dateRange(r.leaveOn, null), kind: r.kind })}
              </li>
            );
          })}
        </ul>
      )}
      {event.state && (
        <details className="rounded-[14px] border border-line bg-card px-4 py-1">
          <summary className="flex min-h-12 cursor-pointer items-center font-semibold">Offer or ask for a ride</summary>
          <EventForm action={rideAction} hidden={{ slug: event.slug, event: event.id }} submit="Post it" variant="secondary" className="pb-3">
            <div className="grid gap-3 md:grid-cols-3">
              <Field label="I" htmlFor="rd-kind"><Select id="rd-kind" name="kind"><option value="have_room">have room</option><option value="need_ride">need a ride</option></Select></Field>
              <Field label="From town (optional)" htmlFor="rd-city"><TextInput id="rd-city" name="from_city" maxLength={80} autoComplete="address-level2" /></Field>
              <Field label="From state" htmlFor="rd-state"><Select id="rd-state" name="from_state" defaultValue=""><option value="" disabled>Pick a state</option>{US_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</Select></Field>
              <Field label="Leaving on" htmlFor="rd-day"><TextInput id="rd-day" name="leave_on" type="date" defaultValue={event.starts_on} /></Field>
              <Field label="How many horses (optional)" htmlFor="rd-spaces"><TextInput id="rd-spaces" name="spaces" type="number" min={1} max={20} /></Field>
              <Field label="Notes (optional)" htmlFor="rd-notes"><TextInput id="rd-notes" name="notes" maxLength={500} /></Field>
            </div>
          </EventForm>
        </details>
      )}
    </Section>
  );
}
