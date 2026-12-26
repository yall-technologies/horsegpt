import Link from "next/link";
import type { Metadata } from "next";
import { myBookings, openOffers } from "@/lib/data/bookings";
import { KIND_LABEL, STATUS_LABEL, lengthText, priceText, whenText, type BookingKind } from "@/lib/booking-core";
import { Badge, ButtonLink, Card, Icon, PageHeader, Tabs } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { bookingExtras, ChildBookings, MyBookingMore, PastBookingMore } from "@features/directory-services/server";
import { setBookingStatus } from "./actions";

const PAST_SHOWN = 10;

export const metadata: Metadata = { title: "Book" };

export default async function BookPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const { kind: k } = await searchParams;
  const kind = (["lesson", "stall", "service"] as const).find((x) => x === k) as BookingKind | undefined;
  const [mine, offers, extras] = await Promise.all([myBookings(), openOffers(kind), bookingExtras()]);
  const upcoming = mine.rows.filter((b) => new Date(b.ends_at) > new Date() && (b.status === "requested" || b.status === "confirmed"));
  const past = mine.rows.filter((b) => new Date(b.ends_at) <= new Date() && extras.has(b.id)).slice(0, PAST_SHOWN);
  return (
    <div className="mx-auto grid max-w-[760px] gap-6">
      <PageHeader title="Book" sub="Lessons, stalls and services from trainers and barns on HorseGPT."
        action={<ButtonLink href="/book/manage" icon="calendar">Take bookings</ButtonLink>} />
      <section aria-labelledby="my-h" className="grid gap-3">
        <h2 id="my-h">Your bookings</h2>
        {mine.state === "error" ? <LoadFailed what="your bookings" href="/book" />
          : upcoming.length === 0 ? <Card tone="cream"><p>Nothing booked yet. Pick a lesson, stall or service below.</p></Card>
          : (
            <ul className="grid gap-2" aria-label="Your bookings">
              {upcoming.map((b) => {
                const st = STATUS_LABEL[b.status];
                return (
                  <li key={b.id} className="grid gap-2 rounded-[14px] border border-line bg-card px-4 py-3">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="min-w-0 flex-1 font-semibold long-text">{b.title}</span>
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </div>
                    <p className="text-[15.5px]">{whenText(b.starts_at, b.tz)}{b.place ? ` · ${b.place}` : ""}{b.horse_name ? ` · ${b.horse_name}` : ""}</p>
                    {b.owner_note && <p className="text-[15px] text-muted">&ldquo;{b.owner_note}&rdquo;</p>}
                    <MyBookingMore b={b} x={extras.get(b.id)} />
                    <div className="flex flex-wrap gap-2">
                      <a href={`/api/bookings/${b.id}/ics`} className="inline-flex min-h-12 items-center gap-2 rounded-[12px] border border-line px-4 font-semibold no-underline"><Icon name="calendar" size={18} />Add to my calendar</a>
                      <form action={setBookingStatus}>
                        <input type="hidden" name="id" value={b.id} /><input type="hidden" name="status" value="cancelled" />
                        <button type="submit" className="inline-flex min-h-12 items-center rounded-[12px] px-4 font-semibold text-error">Cancel</button>
                      </form>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        <p className="text-[14.5px] text-muted">You get an alert here when it&rsquo;s confirmed and again the day before. The calendar file adds a phone alarm 1 hour ahead. Text reminders are coming once texting is switched on.</p>
      </section>
      <ChildBookings />
      {past.length > 0 && (
        <section aria-labelledby="past-h" className="grid gap-3">
          <h2 id="past-h">Past bookings</h2>
          <ul className="grid gap-2" aria-label="Past bookings">
            {past.map((b) => <li key={b.id} className="grid gap-2 rounded-[14px] border border-line bg-card px-4 py-3"><p><span className="font-semibold long-text">{b.title}</span><span className="block text-[15.5px] text-muted">{whenText(b.starts_at, b.tz)}{b.horse_name ? ` · ${b.horse_name}` : ""}</span></p><PastBookingMore b={b} x={extras.get(b.id)} /></li>)}
          </ul>
        </section>
      )}
      <section aria-labelledby="open-h" className="grid gap-3">
        <h2 id="open-h">Open to book</h2>
        <Tabs label="What to book" current={kind ?? "all"} items={[
          { key: "all", label: "All", href: "/book" }, { key: "lesson", label: "Lessons", href: "/book?kind=lesson" },
          { key: "stall", label: "Stalls", href: "/book?kind=stall" }, { key: "service", label: "Services", href: "/book?kind=service" },
        ]} />
        {offers.state === "error" ? <LoadFailed what="open bookings" href="/book" />
          : offers.rows.length === 0 ? <Card tone="cream"><p>No {kind ? `${KIND_LABEL[kind].toLowerCase()}s` : "lessons, stalls or services"} are open yet. Trainers and barns add them from <Link href="/book/manage">Take bookings</Link>.</p></Card>
          : (
            <ul className="grid gap-3 md:grid-cols-2" aria-label="Open to book">
              {offers.rows.map((o) => (
                <li key={o.id}>
                  <Link href={`/book/${o.id}`} className="grid h-full content-start gap-1 rounded-[16px] border border-line bg-card p-4 text-ink no-underline hover:bg-side hover:text-ink">
                    <span className="flex items-center gap-2"><Badge tone="neutral">{KIND_LABEL[o.kind]}</Badge>{o.is_mine && <Badge tone="teal">Yours</Badge>}</span>
                    <span className="text-[18px] font-semibold long-text">{o.title}</span>
                    <span className="text-[15.5px] text-muted">{o.owner_name}{o.place ? ` · ${o.place}` : ""}</span>
                    <span className="text-[15.5px]">{lengthText(o.minutes)}{priceText(o.price_cents) ? ` · ${priceText(o.price_cents)}` : ""}</span>
                    <span className="mt-1 inline-flex items-center gap-1 font-semibold text-teal">See open times<Icon name="chevronRight" size={18} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
      </section>
    </div>
  );
}
