import Link from "next/link";
import type { Metadata } from "next";
import { myOffers } from "@/lib/data/bookings";
import { KIND_LABEL, STATUS_LABEL, hoursText, offerToFields, lengthText, priceText, whenText } from "@/lib/booking-core";
import { Badge, Card, Icon, PageHeader } from "@core/ui";
import { LoadFailed } from "@/components/social/states";
import { OfferForm } from "@/components/booking/offer-form";
import { OfferEdit } from "@/components/booking/offer-edit";
import { bookingExtras, ClientBookingMore, DaysOff, myBusinesses, OfferRules } from "@features/directory-services/server";
import { setBookingStatus, setOfferOpen } from "../actions";

export const metadata: Metadata = { title: "Take bookings" };

export default async function ManageBookingsPage() {
  const [mine, extras, pages] = await Promise.all([myOffers(), bookingExtras(), myBusinesses()]);
  const waiting = mine.rows.reduce((n, o) => n + o.bookings.filter((b) => b.status === "requested").length, 0);
  return (
    <div className="mx-auto grid max-w-[760px] gap-6">
      <div>
        <Link href="/book" className="mb-1 inline-flex min-h-12 items-center gap-1 font-semibold"><Icon name="chevronLeft" size={18} />Book</Link>
        <PageHeader title="Take bookings" sub={waiting ? `${waiting} request${waiting === 1 ? "" : "s"} waiting for your yes.` : "Open your lessons, stalls or services and riders book a time."} />
      </div>
      {mine.state === "error" ? <LoadFailed what="your bookings" href="/book/manage" /> : mine.rows.map(({ offer: o, bookings }) => (
        <section key={o.id} aria-label={o.title} className="grid gap-3 rounded-[16px] border border-line bg-card p-4 md:p-5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral">{KIND_LABEL[o.kind]}</Badge>{!o.active && <Badge tone="warn">Closed</Badge>}
            <h2 className="min-w-0 flex-1 text-[19px] long-text">{o.title}</h2>
            <Link href={`/book/${o.id}`} className="inline-flex min-h-12 items-center font-semibold">Rider view</Link>
          </div>
          <p className="text-[15.5px] text-muted">
            {lengthText(o.minutes)}{priceText(o.price_cents) ? ` · ${priceText(o.price_cents)}` : ""}{o.capacity > 1 ? ` · ${o.capacity} per time` : ""} ·{" "}
            {hoursText(o.open_times)}
          </p>
          {!o.active && <p className="text-[15.5px]">Closed: riders can&rsquo;t book new times. Bookings already made stay as they are.</p>}
          <div className="flex flex-wrap gap-2">
            <OfferEdit initial={offerToFields(o)} title={o.title} />
            <form action={setOfferOpen}><input type="hidden" name="id" value={o.id} /><input type="hidden" name="open" value={o.active ? "off" : "on"} />
              <button type="submit" className="inline-flex min-h-12 items-center gap-2 rounded-[12px] border border-line px-4 font-semibold">
                {o.active ? "Close bookings" : "Reopen bookings"}</button></form>
          </div>
          <OfferRules offer={o.id} pages={pages.rows} />
          {bookings.length === 0 ? <p className="text-[15.5px]">No bookings yet.</p> : (
            <ul className="grid gap-2" aria-label={`Bookings for ${o.title}`}>
              {bookings.map((b) => {
                const st = STATUS_LABEL[b.status];
                return (
                  <li key={b.id} className="grid gap-2 rounded-[14px] border border-line px-4 py-3">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="min-w-0 flex-1 font-semibold">{whenText(b.starts_at, o.tz)} · {b.booker}</span>
                      <Badge tone={st.tone}>{st.label}</Badge>
                    </div>
                    {(b.horse_name || b.note) && <p className="text-[15.5px] long-text">{[b.horse_name, b.note].filter(Boolean).join(" · ")}</p>}
                    <ClientBookingMore b={{ ...b, offer_id: o.id }} x={extras.get(b.id)} />
                    <div className="flex flex-wrap gap-2">
                      {b.status === "requested" && (
                        <form action={setBookingStatus}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="status" value="confirmed" />
                          <button type="submit" className="inline-flex min-h-12 items-center gap-2 rounded-[12px] bg-teal px-4 font-semibold text-white"><Icon name="check" size={18} />Confirm</button></form>
                      )}
                      {(b.status === "requested" || b.status === "confirmed") && (
                        <form action={setBookingStatus}><input type="hidden" name="id" value={b.id} /><input type="hidden" name="status" value={b.status === "requested" ? "declined" : "cancelled"} />
                          <button type="submit" className="inline-flex min-h-12 items-center rounded-[12px] border border-line px-4 font-semibold">{b.status === "requested" ? "Can't do it" : "Cancel"}</button></form>
                      )}
                      {b.status === "confirmed" && <a href={`/api/bookings/${b.id}/ics`} className="inline-flex min-h-12 items-center gap-2 rounded-[12px] border border-line px-4 font-semibold no-underline"><Icon name="calendar" size={18} />Add to my calendar</a>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ))}
      {mine.state !== "error" && mine.rows.length === 0 && <Card tone="cream"><p>Nothing open yet. Add your first lesson, stall or service below.</p></Card>}
      {mine.rows.length > 0 && <DaysOff />}
      <OfferForm />
    </div>
  );
}
