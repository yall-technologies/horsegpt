import "server-only";
import { zonedToUtc } from "@/lib/care-dates";
import { tripCalendarEvent } from "@/lib/data/travel";
import { findPlace } from "@/lib/weather";
import { getTz } from "@core/config/tz";
import type { Saved } from "@core/data/db";
import { save } from "../data/call";
import { updateTrip, type TripPlan } from "../data/trip-plan";
import type { TripBase, TripExtras } from "../services/read-trip";

const CALENDAR_TITLE_MAX = 200;
type Spot = { lat: number | null; lng: number | null };

/** Where a town, ZIP or venue is. Keeps the saved spot when the words didn't change; unknown stays unknown. */
async function spot(words: string | null, before: (Spot & { words: string | null }) | null): Promise<Spot> {
  if (!words) return { lat: null, lng: null };
  if (before && before.words === words && before.lat !== null) return { lat: before.lat, lng: before.lng };
  try {
    const hit = await findPlace(words);
    return { lat: hit?.lat ?? null, lng: hit?.lon ?? null };
  } catch {
    return { lat: null, lng: null };
  }
}

/** The columns this app added to a trip, with the towns looked up. */
export async function planColumns(trip: TripBase, x: TripExtras, before: { plan: TripPlan; destination: string | null } | null): Promise<Record<string, unknown>> {
  const [from, to] = await Promise.all([
    spot(x.fromPlace, before && { words: before.plan.fromPlace, lat: before.plan.fromLat, lng: before.plan.fromLng }),
    spot(trip.destination, before && { words: before.destination, lat: before.plan.toLat, lng: before.plan.toLng }),
  ]);
  return {
    purpose: x.purpose, transport: x.transport, leave_time: x.leaveTime, truck_id: x.truckId, from_place: x.fromPlace, from_lat: from.lat, from_lng: from.lng,
    to_lat: to.lat, to_lng: to.lng, miles: x.miles, fuel_mpg: x.fuelMpg, fuel_price_cents: x.fuelPriceCents,
  };
}

/** Saves an edited trip. The checklist and the horses' own lines are left alone. */
export function saveTripChange(id: string, trip: TripBase, columns: Record<string, unknown>): Promise<Saved> {
  return updateTrip(id, {
    title: trip.title, leave_on: trip.leaveOn, return_on: trip.returnOn, from_state: trip.fromState, to_states: trip.toStates,
    destination: trip.destination, animal_ids: trip.animalIds, trailer_id: trip.trailerId, notes: trip.notes, ...columns,
  });
}

/** Moves the trip's calendar entry along with it, when it has one. */
export async function moveTripOnCalendar(id: string, t: TripBase): Promise<Saved> {
  const event = await tripCalendarEvent(id);
  if (!event) return { ok: true, id };
  const tz = await getTz();
  return save("moveTripOnCalendar", (sb) => sb.from("calendar_events").update({
    title: `Leave for ${t.title}`.slice(0, CALENDAR_TITLE_MAX), notes: t.destination ? `Going to ${t.destination}` : null,
    starts_at: zonedToUtc(t.leaveOn, null, tz), ends_at: t.returnOn && t.returnOn > t.leaveOn ? zonedToUtc(t.returnOn, null, tz) : null, tz,
    equipment_id: t.trailerId, animal_id: t.animalIds.length === 1 ? t.animalIds[0] : null,
  }).eq("id", event).select("id"));
}
