import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import type { BookingKind, BookingStatus, OpenTime } from "@/lib/booking-core";

// Lesson, stall and service booking (migration 20261217260001_horsegpt_bookings.sql).
export type OpenOffer = {
  id: string; kind: BookingKind; title: string; place: string | null; details: string | null; minutes: number; capacity: number;
  price_cents: number | null; tz: string; owner_name: string; profile_slug: string | null; is_mine: boolean;
};
export type Slot = { starts_at: string; ends_at: string; spots_left: number };
export type MyBooking = {
  id: string; offer_id: string; title: string; kind: BookingKind; place: string | null; tz: string; starts_at: string; ends_at: string;
  horse_name: string | null; note: string | null; status: BookingStatus; owner_note: string | null;
};
export type OwnerBooking = { id: string; starts_at: string; ends_at: string; status: BookingStatus; horse_name: string | null; note: string | null; booker: string };
export type MyOffer = {
  offer: { id: string; kind: BookingKind; title: string; place: string | null; details: string | null; minutes: number; capacity: number;
    price_cents: number | null; open_times: OpenTime[]; tz: string; active: boolean };
  bookings: OwnerBooking[];
};

export async function openOffers(kind?: BookingKind): Promise<Loaded<OpenOffer>> {
  const sb = await supabaseServer();
  return loadRows<OpenOffer>(sb.rpc("booking_offers_open", { p_kind: kind ?? null }));
}
export async function offerSlots(offerId: string, days = 14, from?: string): Promise<Loaded<Slot>> {
  const sb = await supabaseServer();
  return loadRows<Slot>(sb.rpc("booking_open_slots", { p_offer: offerId, p_days: days, ...(from ? { p_from: from } : {}) }));
}
export async function myBookings(): Promise<Loaded<MyBooking>> {
  const sb = await supabaseServer();
  return loadRows<MyBooking>(sb.rpc("my_bookings"));
}
export async function myOffers(): Promise<Loaded<MyOffer>> {
  const sb = await supabaseServer();
  return loadRows<MyOffer>(sb.rpc("my_booking_offers"));
}
export type Done = { ok: true; id?: string } | { ok: false; error: string };
export async function rpcSave(fn: string, args: Record<string, unknown>): Promise<Done & { message?: string }> {
  try {
    const sb = await supabaseServer();
    const { data, error } = await sb.rpc(fn, args);
    if (error) return { ok: false, error: error.message ?? "" };
    return { ok: true, id: typeof data === "string" ? data : undefined };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "" };
  }
}
