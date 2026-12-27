"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createTrip } from "@/lib/data/travel";
import { updateTrip } from "../data/trip-plan";
import { text, type FormResult } from "../domain/form";
import { eventForTrip } from "../services/event-for-trip";
import { readTrip } from "../services/read-trip";
import { planColumns } from "../server/save-plan";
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
