"use server";
import { revalidatePath } from "next/cache";
import { putHaulOnTrip } from "../data/haul-requests";
import { no, uuidOrNull, type FormResult } from "../domain/form";
import { refresh } from "../server/haul-shared";

export async function haulToTripAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "request");
  const trip = uuidOrNull(f, "trip");
  if (!id || !trip) return no("Pick a trip.");
  const r = await putHaulOnTrip(id, trip);
  if (!r.ok) return no(r.error);
  refresh();
  revalidatePath(`/travel/trips/${trip}`);
  return { ok: true, message: "It's on your trip. They can follow along." };
}
