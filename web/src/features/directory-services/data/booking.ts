import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { ask } from "./call";
import { today } from "../domain/words";
import type { BookingExtra, BookingRules, ChildBooking, DayOff } from "../domain/types";

export const bookingRules = async (offer: string): Promise<BookingRules | null> => (await ask<BookingRules>("booking_rules", { p_offer: offer })).rows[0] ?? null;
export const childBookings = () => ask<ChildBooking>("child_bookings");
/** What the booking lists add to each booking, by its id. */
export async function bookingExtras(): Promise<Map<string, BookingExtra>> {
  return new Map((await ask<BookingExtra>("booking_extras")).rows.map((r) => [r.id, r]));
}
export async function myDaysOff(): Promise<DayOff[]> {
  const sb = await supabaseServer();
  return (await loadRows<DayOff>(sb.from("biz_days_off").select("id,from_on,to_on,why").gte("to_on", today()).order("from_on"))).rows;
}
