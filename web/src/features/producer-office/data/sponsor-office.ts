import "server-only";
import { db, loaded } from "@core/data/db";
import { readRows } from "./call";

// What the office reads for its Sponsors tab. The database only answers for events the member may see or run.
export type OfficeSponsor = { id: string; name: string; website: string | null; level: string | null; thanks_text: string | null; class_id: string | null; gives_for: string | null };
export type Spot = { id: string; class_id: string | null; kind: string; title: string; details: string | null; price_cents: number | string; gives_for: string | null; status: "open" | "taken" | "closed" };
export type Ask = { id: string; slot_id: string; title: string; business_name: string; website: string | null; note: string | null; who: string | null; status: string };
export type OfficeOffer = { id: string; sponsor_id: string; title: string; details: string | null; for_whom: string; max_claims: number | null; ends_on: string | null; active: boolean };
export type SponsorCount = { sponsor_id: string; name: string; people_saw: number; people_opened: number; claims: number; used: number };

export async function officeSponsors(eventId: string) {
  const { sb } = await db();
  const { data, error } = await sb.from("event_sponsors").select("id,name,website,level,thanks_text,class_id,gives_for").eq("event_id", eventId).order("sort").order("name");
  return loaded(data as OfficeSponsor[] | null, error, "event_sponsors");
}
export async function officeSpots(eventId: string) {
  const { sb } = await db();
  const { data, error } = await sb.from("sponsor_slots").select("id,class_id,kind,title,details,price_cents,gives_for,status").eq("event_id", eventId).order("created_at");
  return loaded(data as Spot[] | null, error, "sponsor_slots");
}
export async function officeOffers(eventId: string) {
  const { sb } = await db();
  const { data, error } = await sb.from("sponsor_offers").select("id,sponsor_id,title,details,for_whom,max_claims,ends_on,active").eq("event_id", eventId).order("created_at");
  return loaded(data as OfficeOffer[] | null, error, "sponsor_offers");
}
export const officeAsks = (eventId: string) => readRows<Ask>("sponsor_asks_list", { p_event: eventId });
export const sponsorCounts = (eventId: string) => readRows<SponsorCount>("sponsor_report", { p_event: eventId });
