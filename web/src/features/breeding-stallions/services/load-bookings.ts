import "server-only";
import { cache } from "react";
import { loadRows, type Loaded } from "@core/data/safe";
import { supabaseServer } from "@core/supabase/server";
import type { BreedingStatus, Method } from "@/lib/data/breeding-types";

export type BookingState = "waiting" | "accepted" | "declined" | "waitlisted" | "withdrawn";
export type Booking = {
  id: string; season_year: number; stallion_animal_id: string; stallion_name: string; mare_animal_id: string | null; mare_name: string | null; mare_registry_id: string | null;
  method: Method | null; note: string | null; state: BookingState; answer: string | null; asked_at: string; answered_at: string | null; asker_id: string; asker: string | null; asker_minor: boolean;
  status: BreedingStatus; fee_cents: number | null; fee_paid_cents: number | null; rebreed: boolean; places_left: number | null; late: boolean;
};
export type MyStallion = { id: string; name: string; barn_name: string | null; is_mine: boolean; waiting: number; booked: number };
export type Season = {
  id: string; animal_id: string; season_year: number; fee_cents: number | null; booking_fee_cents: number | null; chute_fee_cents: number | null; live_foal: boolean; places: number | null; is_open: boolean; note: string | null;
};
export type Right = { id: string; stallion_animal_id: string; holder_name: string; a_year: number; from_year: number; to_year: number | null; note: string | null };

/** Requests to the stallions I work for: waiting ones first. */
export async function loadBookings(stallionId?: string): Promise<Loaded<Booking>> {
  const sb = await supabaseServer();
  return loadRows<Booking>(sb.rpc("breeding_bookings", { p_stallion: stallionId ?? null }));
}
/** Every stallion I own, manage or stand. */
export const loadMyStallions = cache(async (): Promise<Loaded<MyStallion>> => {
  const sb = await supabaseServer();
  return loadRows<MyStallion>(sb.rpc("my_stallions"));
});
/** A stallion's seasons, newest first. Anyone who can see him can see these. */
export async function loadSeasons(animalId: string): Promise<Loaded<Season>> {
  const sb = await supabaseServer();
  return loadRows<Season>(sb.from("stallion_seasons").select("id,animal_id,season_year,fee_cents,booking_fee_cents,chute_fee_cents,live_foal,places,is_open,note").eq("animal_id", animalId).order("season_year", { ascending: false }).limit(50));
}
export async function placesLeft(animalId: string, year: number): Promise<number | null> {
  const sb = await supabaseServer();
  const { data } = await sb.rpc("stallion_places_left", { p_stallion: animalId, p_year: year });
  return typeof data === "number" ? data : null;
}
/** Breeding rights his side has written down, with how many are used each year. Empty for anyone else. */
export async function loadRights(animalId: string): Promise<Loaded<Right & { used: { id: string; season_year: number }[] }>> {
  const sb = await supabaseServer();
  const r = await loadRows<Right & { breedings: { id: string; season_year: number; status: string }[] | null }>(sb.from("breeding_rights").select("id,stallion_animal_id,holder_name,a_year,from_year,to_year,note,breedings(id,season_year,status)").eq("stallion_animal_id", animalId).order("holder_name").limit(200));
  return { ...r, rows: r.rows.map(({ breedings, ...x }) => ({ ...x, used: (breedings ?? []).filter((b) => b.status !== "cancelled") })) };
}
