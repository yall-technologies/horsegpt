"use server";
import { change } from "../data/call";
import { LOST, TEXT, day, id, said, text, type OfficeResult } from "../domain/form";
import { claimLimit } from "../domain/sponsor-rules";
import { after } from "../services/after";

export async function saveOffer(_: OfficeResult, f: FormData): Promise<OfficeResult> {
  const eventId = id(f, "event");
  const sponsor = id(f, "sponsor");
  const title = text(f, "title");
  const limit = claimLimit(text(f, "max_claims"));
  if (!eventId) return said(false, LOST);
  if (!sponsor) return said(false, "Pick the sponsor.");
  if (title.length < 2) return said(false, "Say what the offer is, like \"Free coffee\".");
  if (limit === "bad") return said(false, "How many can claim it should be a number.");
  const r = await change("sponsor_offer_save", {
    p_id: null, p_event: eventId,
    p: { sponsor_id: sponsor, title, details: text(f, "details", TEXT.long), for_whom: text(f, "for_whom") === "everyone" ? "everyone" : "entered", max_claims: limit, ends_on: day(f, "ends_on") ?? "" },
  });
  return after(r, "Offer added. Riders see it on the event page.", eventId);
}
