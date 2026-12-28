"use server";
import { change } from "../data/call";
import { LOST, id, said, text, type OfficeResult } from "../domain/form";
import { NOTICE_LETTERS, parseAudience } from "../domain/notice-audience";
import { after } from "../services/after";

export async function sendNotice(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const eventId = id(f, "event");
  const who = parseAudience(text(f, "who"));
  const body = text(f, "body", NOTICE_LETTERS);
  if (!eventId) return said(false, LOST);
  if (!who) return said(false, "Pick who gets it.");
  if (body.length < 2) return said(false, "Write the notice first.");
  const r = await change<number>("event_blast", { p_event: eventId, p_class: who.classId, p_audience: who.audience, p_body: body });
  const n = r.ok ? Number(r.id) : 0;
  return after(r, n ? `Sent. People who got it: ${n}` : "Saved, but there was nobody to send it to right now.", eventId);
}
