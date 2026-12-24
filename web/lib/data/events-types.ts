import type { PlanStep } from "@/lib/events-core";

export type EventFull = {
  id: string; owner_id: string; slug: string; name: string; kind: string; disciplines: string[]; starts_on: string; ends_on: string | null;
  venue: string | null; city: string | null; state: string | null; lat: number | null; lng: number | null; timezone: string | null;
  entries_open_at: string | null; entries_close_at: string | null; status: string; about: string | null; flyer_path: string | null;
  venue_map_path: string | null; payment_link: string | null; contact: string | null; added_money_cents: number;
  arena_status: string | null; arena_note: string | null; arena_status_at: string | null;
};
export const EVENT_COLS = "id,owner_id,slug,name,kind,disciplines,starts_on,ends_on,venue,city,state,lat,lng,timezone,entries_open_at,entries_close_at,status,about,flyer_path,venue_map_path,payment_link,contact,added_money_cents,arena_status,arena_note,arena_status_at";

export type ClassRow = {
  id: string; name: string; discipline: string | null; kind: string; division_count: number; entry_fee_cents: number; office_fee_cents: number;
  added_money_cents: number; payback_pct: number | null; places_paid: number | null; go_rounds: number; sort: number; starts_at: string | null;
  status: string; show_on_horsegpt: boolean; max_horses_per_rider: number | null;
};
export type Division = { id: string; class_id: string; division: string; sort: number; purse_cents: number | null; payout_pcts: number[] };
export type Extra = { id: string; kind: string; label: string; price_cents: number; per_night: boolean; qty_available: number | null };
export type ScheduleRow = { id: string; class_id: string | null; starts_at: string; label: string; arena: string | null };
export type UpdateRow = { id: string; class_id: string | null; kind: string; message: string | null; created_at: string };
export type Sponsor = { id: string; name: string; website: string | null; level: string | null; thanks_text: string | null };
export type Shift = { id: string; role: string; starts_at: string; ends_at: string; volunteer_id: string | null; status: string; note: string | null };
export type Entry = {
  id: string; class_id: string; animal_id: string | null; horse_name: string | null; rider_name: string | null; status: string; fee_cents: number;
  back_number: string | null; draw_position: number | null; ride_at: string | null; start_pref: string; notes: string | null; created_at: string;
};
export type EntryExtra = { id: string; event_extra_id: string; entry_id: string | null; qty: number; price_cents: number };
export type StallBooking = {
  id: string; event_extra_id: string | null; kind: string; arrive_on: string; depart_on: string; qty: number; animal_id: string | null;
  status: string; stall_label: string | null; note: string | null;
};
export type Total = { entries_cents: number; extras_cents: number; stalls_cents: number; total_cents: number };
export type Rsvp = { status: string; guests: number };
export type Plan = { id: string; entry_id: string | null; animal_id: string | null; run_at: string; steps: PlanStep[]; notes: string | null };
export type DrawRow = { draw_position: number; ride_at: string | null; drag_before: boolean; back_number: string | null; rider_name: string; horse_name: string; entry_status: string };
export type BoardRow = {
  slot: string; draw_position: number | null; rider_name: string; horse_name: string; division: string | null; place: number | null; place_label: string | null;
  time_seconds: number | null; time_text: string | null; no_time_code: string | null; gap_seconds: number | null; time_to_beat: number | null;
};
export type Live = { classId: string; draw: DrawRow[]; board: BoardRow[] | null };
/** The part of an event that changes while the show runs. */
export type LiveNow = Pick<EventFull, "arena_status" | "arena_note" | "arena_status_at"> & { updates: UpdateRow[]; live: Live[] };

export type EventPage = {
  /** The live board's mark when this was read; null when the show isn't live. */
  stamp: string | null;
  event: EventFull; mine: boolean; classes: ClassRow[]; divisions: Division[]; extras: Extra[]; schedule: ScheduleRow[]; updates: UpdateRow[];
  sponsors: Sponsor[]; shifts: Shift[]; entries: Entry[]; entryExtras: EntryExtra[]; stalls: StallBooking[]; total: Total | null; rsvp: Rsvp | null;
  watching: boolean; plans: Plan[]; live: Live[]; failed: boolean; userId: string;
};
