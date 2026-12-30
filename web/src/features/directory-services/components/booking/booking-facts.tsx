import { Badge } from "@core/ui/badge";
import { ButtonLink } from "@core/ui/button";
import type { BookingStatus } from "@/lib/booking-core";
import { sayOutcome } from "../../actions/say-outcome";
import type { BookingExtra } from "../../domain/types";
import { canMove } from "../../domain/booking";
import { BizForm } from "../biz-form";

type B = { id: string; offer_id: string; starts_at: string; status: BookingStatus };
const OUTCOME: Record<string, string> = { done: "Done", client_no_show: "You were marked as missing it", pro_no_show: "You said they didn't come", disputed: "You two don't agree on this one" };

/** Under one of my own bookings: the address given, moving it, and the rule for calling it off late. */
export function MyBookingMore({ b, x }: { b: B; x: BookingExtra | undefined }) {
  if (!x) return null;
  const [move, live] = [canMove(b, x.cancel_hours), b.status === "confirmed"];
  return (
    <>
      {x.address && <p className="text-[15px] long-text">They come to {x.address}</p>}
      {x.by_pass && <p className="text-[15px]">Paid with your pack</p>}
      {live && x.cancel_hours > 0 && <p className="text-[14.5px] text-muted">{move ? `Free to move or cancel until ${x.cancel_hours} hours before.` : "It's inside their cancel time now, so cancelling counts as late."}</p>}
      <div className="flex flex-wrap gap-2">
        {move && <ButtonLink href={`/book/${b.offer_id}?move=${b.id}`} size="sm">Move it</ButtonLink>}
        {x.page_slug && <ButtonLink href={`/messages/new?profile=${encodeURIComponent(x.page_slug)}`} size="sm" icon="envelope">Message</ButtonLink>}
      </div>
    </>
  );
}
/** Under a booking whose time has passed: say how it went, review them, or book the next one. */
export function PastBookingMore({ b, x }: { b: B; x: BookingExtra | undefined }) {
  if (!x) return null;
  return (
    <>
      {(x.outcome || x.late_cancel) && <p><Badge>{x.outcome ? OUTCOME[x.outcome] : "Cancelled late"}</Badge></p>}
      <div className="flex flex-wrap items-start gap-2">
        {b.status !== "declined" && <ButtonLink href={`/book/${b.offer_id}`} size="sm" icon="calendar">Book again</ButtonLink>}
        {b.status === "confirmed" && x.page_slug && !x.reviewed && x.outcome !== "client_no_show" && <ButtonLink href={`/profiles/${x.page_slug}#reviews`} size="sm" icon="star">Leave a review</ButtonLink>}
        {b.status === "confirmed" && !x.outcome && <BizForm action={sayOutcome} submit="They didn't come" sure="Tap again: they didn't come" hidden={{ id: b.id, outcome: "pro_no_show" }} variant="ghost" size="sm" after="done" />}
      </div>
    </>
  );
}
const SAID: Record<string, string> = { done: "Done", client_no_show: "They didn't come", pro_no_show: "They say you didn't come", disputed: "You two don't agree on this one" };
/** Under a booking somebody made with me: their address, moving it, and what happened. */
export function ClientBookingMore({ b, x }: { b: B; x: BookingExtra | undefined }) {
  if (!x) return null;
  const past = new Date(b.starts_at) < new Date(), live = b.status === "requested" || b.status === "confirmed";
  return (
    <>
      {x.address && <p className="long-text"><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(x.address)}`} target="_blank" rel="noopener noreferrer">{x.address}</a></p>}
      <p className="flex flex-wrap gap-2 empty:hidden">{x.by_pass && <Badge tone="ok">Pack</Badge>}{x.late_cancel && <Badge tone="warn">Cancelled late</Badge>}{x.outcome && <Badge>{SAID[x.outcome]}</Badge>}</p>
      <div className="flex flex-wrap items-start gap-2 empty:hidden">
        {live && !past && <ButtonLink href={`/book/${b.offer_id}?move=${b.id}`} size="sm">Move it</ButtonLink>}
        {x.handle && <ButtonLink href={`/members/${x.handle}`} size="sm" icon="envelope">Message them</ButtonLink>}
        {past && b.status === "confirmed" && !x.outcome && <><BizForm action={sayOutcome} submit="It's done" hidden={{ id: b.id, outcome: "done" }} size="sm" after="done" /><BizForm action={sayOutcome} submit="They didn't come" sure="Tap again: they didn't come" hidden={{ id: b.id, outcome: "client_no_show" }} variant="ghost" size="sm" after="done" /></>}
        {x.outcome === "pro_no_show" && <BizForm action={sayOutcome} submit="I was there" sure="Tap again: I was there" hidden={{ id: b.id, outcome: "done" }} size="sm" after="done" />}
      </div>
    </>
  );
}
