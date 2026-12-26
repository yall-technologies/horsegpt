import "server-only";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { Booking } from "../domain/bookings-types";

/** Requests to the stallions I work for: waiting ones first. */
export async function loadBookings(stallionId?: string): Promise<Loaded<Booking>> {
  const sb = await supabaseServer();
  return loadRows<Booking>(sb.rpc("breeding_bookings", { p_stallion: stallionId ?? null }));
}
