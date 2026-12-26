import "server-only";
import { db, loaded, type Loaded } from "@core/data/db";
import { readRows } from "./call";

export type Venue = { id: string; slug: string; name: string; city: string | null; state: string | null; address: string | null; lat: number | null; lng: number | null };
export type Review = { id: string; name: string; mine: boolean; stars: number; ground: number | null; body: string | null; updated_at: string };
const COLS = "id,slug,name,city,state,address,lat,lng";
const SHOWN = 60;

export async function listVenues(q: string, state: string): Promise<Loaded<Venue>> {
  const { sb } = await db();
  let ask = sb.from("event_venues").select(COLS).order("name").limit(SHOWN);
  const words = q.replace(/[%_\\,()]/g, " ").trim();
  if (words) ask = ask.ilike("name", `%${words}%`);
  if (state) ask = ask.eq("state", state);
  const { data, error } = await ask;
  return loaded(data as Venue[] | null, error, "listVenues");
}
export async function venueBySlug(slug: string): Promise<{ venue: Venue | null; failed: boolean }> {
  const { sb } = await db();
  const { data, error } = await sb.from("event_venues").select(COLS).eq("slug", slug).maybeSingle();
  return { venue: data as Venue | null, failed: Boolean(error) };
}
export const venueReviews = (venue: string) => readRows<Review>("event_venue_reviews_list", { p_venue: venue });
export async function timesAt(venue: string): Promise<number> {
  const { sb } = await db();
  return Number((await sb.rpc("event_venue_entries", { p_venue: venue })).data ?? 0);
}
