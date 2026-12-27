import "server-only";
import { revalidatePath } from "next/cache";
import { type TripHorseEdit } from "../data/trip-horses";
import { dayOrNull, textOrNull, timeOrNull, uuidOrNull } from "../domain/form";
import { HORSE_MAX } from "../domain/horse-max";

export function refresh(f: FormData) {
  const trip = uuidOrNull(f, "trip");
  if (trip) revalidatePath(`/travel/trips/${trip}`);
  revalidatePath("/travel");
}
export function horseIn(f: FormData, name: string): TripHorseEdit {
  return {
    animal_id: uuidOrNull(f, "animal"), horse_name: name, owner_name: textOrNull(f, "owner", HORSE_MAX.name),
    feed_notes: textOrNull(f, "feed", HORSE_MAX.notes), care_notes: textOrNull(f, "care", HORSE_MAX.notes),
    pickup_place: textOrNull(f, "pickupPlace", HORSE_MAX.place), pickup_on: dayOrNull(f, "pickupOn"), pickup_time: timeOrNull(f, "pickupTime"),
    dropoff_place: textOrNull(f, "dropoffPlace", HORSE_MAX.place), dropoff_on: dayOrNull(f, "dropoffOn"), dropoff_time: timeOrNull(f, "dropoffTime"),
    stall: textOrNull(f, "stall", HORSE_MAX.stall),
  };
}
