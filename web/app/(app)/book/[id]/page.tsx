import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { offerSlots, openOffers } from "@/lib/data/bookings";
import { KIND_LABEL, groupByDay, lengthText, priceText } from "@/lib/booking-core";
import { Badge, Card, Icon, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { BookForm } from "@/components/booking/book-form";
import { bookingExtras, bookingRules, myHorseNames, ruleLines, WaitPart } from "@features/directory-services/server";

export const metadata: Metadata = { title: "Book a time" };

const DAYS_SHOWN = 31;
const DAY_MS = 86_400_000;
const DATE_CHARS = 10;

export default async function BookOfferPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ move?: string; from?: string }> }) {
  const [{ id }, { move, from: f }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const now = Date.now(), from = f && /^\d{4}-\d{2}-\d{2}$/.test(f) && !Number.isNaN(Date.parse(f)) ? f : undefined;
  const [offers, slots, rules, horses, extras] = await Promise.all([openOffers(), offerSlots(id, DAYS_SHOWN, from), bookingRules(id), myHorseNames(), move ? bookingExtras() : null]);
  const o = offers.rows.find((x) => x.id === id);
  if (!o) {
    if (offers.state === "error") return <LoadFailed what="this booking" href={`/book/${id}`} />;
    notFound();
  }
  const days = groupByDay(slots.rows, o.tz).map((d) => ({
    day: d.day, label: d.label,
    slots: d.slots.map((s) => ({ starts_at: s.starts_at, label: new Date(s.starts_at).toLocaleTimeString("en-US", { timeZone: o.tz, hour: "numeric", minute: "2-digit" }), spots_left: s.spots_left })),
  }));
  const next = (from ? Date.parse(from) : now) + DAYS_SHOWN * DAY_MS, more = rules !== null && next < now + rules.ahead_days * DAY_MS;
  const later = `/book/${id}?${new URLSearchParams({ ...(move ? { move } : {}), from: new Date(next).toISOString().slice(0, DATE_CHARS) })}`;
  const moving = move && extras?.has(move) ? { id: move, back: o.is_mine ? "/book/manage" : "/book" } : undefined;
  return (
    <div className="mx-auto grid max-w-[680px] gap-5">
      <div>
        <Link href="/book" className="mb-1 inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Book</Link>
        <PageHeader title={moving ? `Move: ${o.title}` : o.title} sub={`${o.owner_name}${o.place ? ` · ${o.place}` : ""}`} />
      </div>
      <Card tone="cream" className="grid gap-1">
        <p className="flex flex-wrap items-center gap-2"><Badge tone="neutral">{KIND_LABEL[o.kind]}</Badge>
          <span>{lengthText(o.minutes)}{priceText(o.price_cents) ? ` · ${priceText(o.price_cents)}, paid to them directly` : ""}{o.capacity > 1 ? ` · up to ${o.capacity} per time` : ""}</span></p>
        {o.details && <p className="text-[15.5px] long-text">{o.details}</p>}
        <p className="text-[14.5px] text-muted">Times shown in {o.tz.replace("_", " ")} time.</p>
        {rules && ruleLines(rules).map((l) => <p key={l} className="text-[15px]">{l}</p>)}
      </Card>
      {o.is_mine && !moving ? <Card><p>This is yours. Riders see these open times. Manage requests in <Link href="/book/manage">Take bookings</Link>.</p></Card>
        : slots.state === "error" ? <LoadFailed what="open times" href={`/book/${id}`} />
        : <BookForm offerId={o.id} days={days} horses={horses} moving={moving} rules={rules ? { yesAtOnce: rules.yes_at_once, needsAddress: rules.needs_address, passLeft: rules.pass_left ?? 0 } : undefined} />}
      {more && <p><Link href={later} className="inline-flex min-h-12 items-center gap-1 font-semibold">Later days<Icon name="chevronRight" size={18} /></Link></p>}
      {!o.is_mine && !moving && rules && <WaitPart offer={o.id} waiting={rules.waiting} open={days.length === 0} />}
    </div>
  );
}
