"use server";
import { revalidatePath } from "next/cache";
import { change } from "../data/call";
import { LEAST, LOST, TEXT, id, said, text, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

export async function saveThanks(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const eventId = id(f, "event");
  const body = text(f, "body", TEXT.long);
  if (!eventId) return said(false, LOST);
  if (body.length < LEAST.note) return said(false, "Write a few words first.");
  const r = await change("event_thanks_save", { p_event: eventId, p_body: body });
  if (r.ok) revalidatePath("/events/[slug]", "page");
  return after(r, "Saved. The show office can read your note.", eventId);
}
