"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { change } from "../data/call";
import { TEXT, day, id, said, text, type OfficeResult } from "../domain/form";

/** A new draft with the same classes and prices on new dates, then straight to its details. */
export async function copyEventAction(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const event = id(f, "event");
  const starts = day(f, "starts_on");
  if (!event) return said(false, "Pick the event to copy.");
  if (!starts) return said(false, "Add the new first day.");
  const r = await change<string>("event_copy", { p_event: event, p_starts_on: starts, p_name: text(f, "name", TEXT.place) || null });
  if (!r.ok) return said(false, r.error);
  revalidatePath("/producer");
  redirect(`/producer/events/${r.id}?tab=details&note=copied`);
}
