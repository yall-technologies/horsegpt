"use server";
import { change } from "../data/call";
import { LOST, id, on, said, type OfficeResult } from "../domain/form";
import { after } from "../services/after";

export async function hideThanks(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const eventId = id(f, "event");
  const note = id(f, "id");
  const hide = on(f, "hide");
  if (!eventId || !note) return said(false, LOST);
  const r = await change("event_thanks_hide", { p_id: note, p_hide: hide });
  return after(r, hide ? "Hidden. It won't print." : "Showing again.", eventId, `/print/thanks/${eventId}`);
}
