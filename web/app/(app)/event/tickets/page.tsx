import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { PageHeader } from "@/components/ui/page-header";
import { dollars } from "@/lib/auction";
import { myTicketOrders } from "@/lib/data/events-extra";
import { getTz } from "@/lib/tz";
import { eventDates, eventPlace, timeIn } from "../_parts";

export const metadata: Metadata = { title: "My tickets" };

// Spectator tickets the member bought by card (saved from Stripe, test mode for now). Show this at the gate.
export default async function MyTicketsPage() {
  const [r, tz] = await Promise.all([myTicketOrders(), getTz()]);
  if (r.state === "missing") return <><PageHeader title="My tickets" /><EmptyState icon="ticket" title="Tickets aren't switched on yet" body="Nothing is lost. Check back soon." /></>;
  if (r.state === "error") return <><PageHeader title="My tickets" /><ErrorState title="Your tickets can't be read right now" body="Check your signal and try again." /></>;
  if (!r.rows.length) {
    return (
      <>
        <PageHeader title="My tickets" />
        <EmptyState icon="ticket" title="No tickets yet" body="Tickets you buy by card on an event's Visit tab show here." action={{ label: "Find an event", href: "/event" }} />
      </>
    );
  }
  return (
    <>
      <PageHeader title="My tickets" />
      <ul className="grid gap-3" aria-label="Your tickets">
        {r.rows.map((o) => (
          <li key={o.id}>
            <Card className="grid gap-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link href={`/event/${o.event_id}?tab=visit`} className="font-semibold long-text underline-offset-2 hover:underline">{o.event?.name ?? "Event"}</Link>
                <div className="flex gap-2">
                  {o.test_mode && <Badge>Test</Badge>}
                  {o.status === "refunded" ? <Badge tone="warn">Refunded</Badge> : <Badge tone="ok">Paid</Badge>}
                </div>
              </div>
              <p className="long-text"><span className="num">{o.qty}</span> × {o.ticket_name} · <span className="num">{dollars(o.amount_cents)}</span></p>
              {o.event && <p className="text-[15px] text-muted long-text">{eventDates({ starts_on: o.event.starts_on, ends_on: null })}{eventPlace(o.event) ? ` · ${eventPlace(o.event)}` : ""}</p>}
              <p className="text-[14px] text-muted">Bought {timeIn(o.paid_at, tz)}{o.test_mode ? " · test mode, no real money moved" : ""}</p>
            </Card>
          </li>
        ))}
      </ul>
    </>
  );
}
