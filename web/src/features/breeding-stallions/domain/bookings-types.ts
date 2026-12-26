import type { BreedingStatus, Method } from "@/lib/data/breeding-types";
export type BookingState = "waiting" | "accepted" | "declined" | "waitlisted" | "withdrawn";
export type Booking = {
  id: string; season_year: number; stallion_animal_id: string; stallion_name: string; mare_animal_id: string | null; mare_name: string | null; mare_registry_id: string | null;
  method: Method | null; note: string | null; state: BookingState; answer: string | null; asked_at: string; answered_at: string | null; asker_id: string; asker: string | null; asker_minor: boolean;
  status: BreedingStatus; fee_cents: number | null; fee_paid_cents: number | null; rebreed: boolean; places_left: number | null; late: boolean;
};
export type MyStallion = { id: string; name: string; barn_name: string | null; is_mine: boolean; can_edit: boolean; waiting: number; booked: number };
export type Season = {
  id: string; animal_id: string; season_year: number; fee_cents: number | null; booking_fee_cents: number | null; chute_fee_cents: number | null; live_foal: boolean; places: number | null; is_open: boolean; note: string | null;
};
export type Right = { id: string; stallion_animal_id: string; holder_name: string; a_year: number; from_year: number; to_year: number | null; note: string | null };
