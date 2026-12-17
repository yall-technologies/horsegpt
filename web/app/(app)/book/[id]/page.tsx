import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { offerSlots, openOffers } from "@/lib/data/bookings";
import { KIND_LABEL, groupByDay, lengthText, priceText } from "@/lib/booking-core";
import { Badge, Card, Icon, PageHeader } from "@/components/ui";
import { LoadFailed } from "@/components/social/states";
import { BookForm } from "@/components/booking/book-form";

export const metadata: Metadata = { title: "Book a time" };

export default async function BookOfferPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [offers, slots] = await Promise.all([openOffers(), offerSlots(id, 21)]);
  const o = offers.rows.find((x) => x.id === id);
  if (!o) {
    if (offers.state === "error") return <LoadFailed what="this booking" href={`/book/${id}`} />;
    notFound();
  }
  const days = groupByDay(slots.rows, o.tz).map((d) => ({
    day: d.day, label: d.label,
    slots: d.slots.map((s) => ({ starts_at: s.starts_at, label: new Date(s.starts_at).toLocaleTimeString("en-US", { timeZone: o.tz, hour: "numeric", minute: "2-digit" }), spots_left: s.spots_left })),
  }));
  return (
    <div className="mx-auto grid max-w-[680px] gap-5">
      <div>
        <Link href="/book" className="mb-1 inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Book</Link>
        <PageHeader title={o.title} sub={`${o.owner_name}${o.place ? ` · ${o.place}` : ""}`} />
      </div>
      <Card tone="cream" className="grid gap-1">
        <p className="flex flex-wrap items-center gap-2"><Badge tone="neutral">{KIND_LABEL[o.kind]}</Badge>
          <span>{lengthText(o.minutes)}{priceText(o.price_cents) ? ` · ${priceText(o.price_cents)}, paid to them directly` : ""}{o.capacity > 1 ? ` · up to ${o.capacity} per time` : ""}</span></p>
        {o.details && <p className="text-[15.5px] long-text">{o.details}</p>}
        <p className="text-[14.5px] text-muted">Times shown in {o.tz.replace("_", " ")} time.</p>
      </Card>
      {o.is_mine ? <Card><p>This is yours. Riders see these open times. Manage requests in <Link href="/book/manage">Take bookings</Link>.</p></Card>
        : slots.state === "error" ? <LoadFailed what="open times" href={`/book/${id}`} />
        : <BookForm offerId={o.id} days={days} />}
    </div>
  );
}
