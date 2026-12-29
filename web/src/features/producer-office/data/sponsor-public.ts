import "server-only";
import { db, loaded } from "@core/data/db";
import { todayIn, DEFAULT_TZ } from "@/lib/care-dates";
import { readRows } from "./call";

// What the public event page shows about sponsors, offers and thank-you notes.
export type PublicSponsor = { id: string; name: string; website: string | null; level: string | null; thanks_text: string | null; gives_for: string | null; classes: { name: string } | null };
export type Offer = { id: string; sponsor: string; title: string; details: string | null; for_whom: string; ends_on: string | null; left_over: number | null; my_code: string | null; my_status: string | null; can_claim: boolean };
type OpenSpot = { id: string; title: string; price_cents: number | string; events: { status: string; starts_on: string; ends_on: string | null } | null };

export async function publicSponsors(eventId: string) {
  const { sb } = await db();
  const { data, error } = await sb.from("event_sponsors").select("id,name,website,level,thanks_text,gives_for,classes(name)").eq("event_id", eventId).order("sort").order("name");
  return loaded(data as unknown as PublicSponsor[] | null, error, "event_sponsors");
}
export const eventOffers = (eventId: string) => readRows<Offer>("sponsor_offers_list", { p_event: eventId });

export async function openSpots(eventId: string) {
  const { sb } = await db();
  const { data, error } = await sb.from("sponsor_slots").select("id,title,price_cents,events!inner(status,starts_on,ends_on)").eq("event_id", eventId).eq("status", "open").order("price_cents", { ascending: false });
  const today = todayIn(DEFAULT_TZ);
  const rows = loaded(data as unknown as OpenSpot[] | null, error, "sponsor_slots").rows;
  return rows.filter((s) => s.events && ["published", "live"].includes(s.events.status) && (s.events.ends_on ?? s.events.starts_on) >= today);
}

export async function myThanks(eventId: string): Promise<{ can: boolean; body: string }> {
  const { sb, userId } = await db();
  if (!userId) return { can: false, body: "" };
  const [can, mine] = await Promise.all([
    sb.rpc("event_thanks_can", { p_event: eventId }),
    sb.from("event_thanks").select("body").eq("event_id", eventId).eq("user_id", userId).maybeSingle(),
  ]);
  return { can: can.data === true, body: (mine.data as { body: string } | null)?.body ?? "" };
}
