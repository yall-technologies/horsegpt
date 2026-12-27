import Link from "next/link";
import { ActionButton } from "@/components/travel/action-button";
import { Badge, Card } from "@core/ui";
import { longDate } from "@/lib/care-dates";
import { stateName } from "@/lib/travel/states";
import { answerHaulAction } from "../actions/answer-haul";
import type { HaulRequest } from "../data/haul-requests";
import { money } from "../domain/form";
import { HAUL_STATUS } from "../domain/words";
import { HaulQuoteForm, HaulReviewForm, HaulToTripForm } from "./haul-request-forms";
import { TripFact } from "./trip-summary";

const TONE = { asked: "warn", quoted: "warn", accepted: "teal", done: "ok", declined: undefined, cancelled: undefined } as const;
const place = (city: string | null, state: string) => (city ? `${city}, ${state}` : stateName(state));

function Answer({ r, what, label, busy, primary }: { r: HaulRequest; what: string; label: string; busy: string; primary?: boolean }) {
  return <ActionButton action={answerHaulAction} hidden={{ request: r.id, what }} label={label} busy={busy} variant={primary ? "primary" : "secondary"} />;
}

/** The buttons for where this haul stands, and only the ones this side may press. */
function Steps({ r, trips, today, canReview }: { r: HaulRequest; trips: { id: string; label: string }[]; today: string; canReview: boolean }) {
  if (r.status === "asked") return r.i_haul ? <><HaulQuoteForm requestId={r.id} again={false} /><Answer r={r} what="decline" label="Say no" busy="Saving…" /></> : <><p className="text-muted">Waiting for {r.other_name} to send a price.</p><Answer r={r} what="decline" label="Take it back" busy="Saving…" /></>;
  if (r.status === "quoted") return r.i_haul ? <><p className="text-muted">Waiting for {r.other_name} to agree.</p><details><summary className="min-h-11 cursor-pointer content-center font-semibold text-teal">Change the price</summary><HaulQuoteForm requestId={r.id} again /></details><Answer r={r} what="decline" label="Take it back" busy="Saving…" /></>
    : <div className="flex flex-wrap gap-2"><Answer r={r} what="accept" label="Agree to this price" busy="Saving…" primary /><Answer r={r} what="decline" label="Say no" busy="Saving…" /></div>;
  if (r.status === "accepted") {
    const over = r.leave_on <= today;
    return (
      <>
        {r.trip_id ? <p><Link href={`/travel/trips/${r.trip_id}`} className="inline-flex min-h-11 items-center font-semibold">Open the trip</Link></p>
          : r.i_haul && (trips.length > 0 ? <HaulToTripForm requestId={r.id} trips={trips} /> : <p><Link href="/travel/trips/new" className="inline-flex min-h-11 items-center font-semibold">Plan a trip to put this haul on</Link></p>)}
        {r.i_done ? <p className="text-muted">You marked it done. Waiting for {r.other_name} to do the same.</p> : (
          <div className="flex flex-wrap gap-2">
            {over && <Answer r={r} what="done" label="The haul is done" busy="Saving…" primary />}
            {!r.they_done && <Answer r={r} what="cancel" label="Call it off" busy="Saving…" />}
          </div>
        )}
        {r.they_done && !r.i_done && <p>{r.other_name} marked it done.</p>}
      </>
    );
  }
  if (r.status === "done" && canReview && r.can_review) return r.reviewed ? <p className="text-muted">You reviewed this haul.</p> : <HaulReviewForm requestId={r.id} name={r.other_name} />;
  return null;
}

export function HaulRequestCard({ r, trips, today, canReview }: { r: HaulRequest; trips: { id: string; label: string }[]; today: string; canReview: boolean }) {
  const route = `${place(r.from_city, r.from_state)} to ${place(r.to_city, r.to_state)}`;
  return (
    <Card id={`r-${r.id}`} className="grid gap-2 scroll-mt-24">
      <div className="flex flex-wrap items-center gap-2"><Badge tone={TONE[r.status]}>{HAUL_STATUS[r.status]}</Badge><Badge>{r.i_haul ? "You haul" : "Your horses ride"}</Badge></div>
      <h3 className="long-text text-[18px]">{route}</h3>
      <p className="text-muted">Leaving {longDate(r.leave_on)} · {r.horses} {r.horses === 1 ? "horse" : "horses"} · with <Link href={`/travel/haul/hauler/${r.other_id}`} className="font-semibold">{r.other_name}</Link></p>
      {r.quote_cents !== null && <p><span className="font-semibold">Price:</span> {r.quote_cents === 0 ? "Free" : money(r.quote_cents)}{r.quote_note ? `. ${r.quote_note}` : ""}</p>}
      <TripFact label="Pick up" value={r.pickup_place} />
      <TripFact label="Drop off" value={r.dropoff_place} />
      <TripFact label="Message" value={r.message} />
      {r.horse_rows.length > 0 && <ul className="grid gap-1 border-t border-line pt-2">{r.horse_rows.map((h, i) => <li key={`${h.name}-${i}`} className="long-text"><span className="font-semibold">{h.name}</span>{h.feed ? `. Feed: ${h.feed}` : ""}{h.care ? `. Care: ${h.care}` : ""}</li>)}</ul>}
      <Steps r={r} trips={trips} today={today} canReview={canReview} />
    </Card>
  );
}
