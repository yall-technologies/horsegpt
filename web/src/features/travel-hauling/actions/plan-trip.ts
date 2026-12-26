"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createTrip, getTrip } from "@/lib/data/travel";
import { getTripPlan, updateTrip } from "../data/trip-plan";
import { text, uuidOrNull, type FormResult } from "../domain/form";
import { eventForTrip } from "../services/event-for-trip";
import { readTrip } from "../services/read-trip";
import { moveTripOnCalendar, planColumns, saveTripChange } from "../services/save-plan";
import { startingChecklist } from "../services/starting-checklist";

export async function planTripAction(_: FormResult, f: FormData): Promise<FormResult> {
  const read = await readTrip(f);
  if (!read.ok) return { ok: false, message: read.message };
  const saved = await createTrip({ ...read.trip, checklist: await startingChecklist(f) });
  if (!saved.ok) return { ok: false, message: saved.error };
  const event = text(f, "event") ? await eventForTrip(text(f, "event")) : null;
  const extra = await updateTrip(saved.id, { ...(await planColumns(read.trip, read.extras, null)), ...(event ? { event_ref: event.id } : {}) });
  revalidatePath("/travel");
  // The trip exists now: saying "not saved" here would make a second one on the next tap.
  redirect(extra.ok ? `/travel/trips/${saved.id}?new=1` : `/travel/trips/${saved.id}/edit?partial=1`);
}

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
