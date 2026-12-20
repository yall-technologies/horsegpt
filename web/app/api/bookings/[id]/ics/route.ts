import { NextResponse } from "next/server";
import { getMe } from "@core/supabase/server";
import { myBookings, myOffers } from "@/lib/data/bookings";
import { bookingIcs } from "@/lib/booking-core";

// One booking as a calendar file (rider or owner), with a 1-hour phone alarm.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await params;
  const mine = (await myBookings()).rows.find((b) => b.id === id);
  let ics: string | null = null;
  if (mine) ics = bookingIcs({ id, title: mine.title, place: mine.place, starts_at: mine.starts_at, ends_at: mine.ends_at, note: mine.horse_name });
  else {
    for (const o of (await myOffers()).rows) {
      const b = o.bookings.find((x) => x.id === id);
      if (b) { ics = bookingIcs({ id, title: `${o.offer.title}: ${b.booker}`, place: o.offer.place, starts_at: b.starts_at, ends_at: b.ends_at, note: b.horse_name }); break; }
    }
  }
  if (!ics) return new NextResponse("Not found", { status: 404 });
  return new NextResponse(ics, {
    headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": `attachment; filename="booking.ics"`, "Cache-Control": "private, no-store" },
  });
}
