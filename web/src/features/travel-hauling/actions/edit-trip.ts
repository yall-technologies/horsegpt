"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getTrip } from "@/lib/data/travel";
import { getTripPlan } from "../data/trip-plan";
import { uuidOrNull, type FormResult } from "../domain/form";
import { readTrip } from "../services/read-trip";
import { moveTripOnCalendar, planColumns, saveTripChange } from "../server/save-plan";

export async function editTripAction(_: FormResult, f: FormData): Promise<FormResult> {
  const id = uuidOrNull(f, "trip");
  const [before, plan] = id ? await Promise.all([getTrip(id), getTripPlan(id)]) : [null, null];
  if (!id || !before || !plan) return { ok: false, message: "That trip isn't on your list any more." };
  const read = await readTrip(f);
  if (!read.ok) return { ok: false, message: read.message };
  const saved = await saveTripChange(id, read.trip, await planColumns(read.trip, read.extras, { plan, destination: before.destination }));
  if (!saved.ok) return { ok: false, message: saved.error };
  const moved = await moveTripOnCalendar(id, read.trip);
  revalidatePath("/travel");
  revalidatePath(`/travel/trips/${id}`);
  revalidatePath("/calendar");
  if (!moved.ok) return { ok: false, message: "Your trip is saved, but your calendar didn't change. Tap Save changes again." };
  redirect(`/travel/trips/${id}`);
}
