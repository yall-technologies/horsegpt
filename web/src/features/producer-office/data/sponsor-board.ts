import "server-only";
import { db, loaded } from "@core/data/db";
import { readRows } from "./call";

// The member's side: events looking for sponsors, and what this member asked for.
export type BoardSpot = { slot_id: string; event_id: string; event_name: string; slug: string; starts_on: string; city: string | null; state: string | null; kind: string; title: string; details: string | null; price_cents: number | string; my_status: string | null };
export type MyAsk = { id: string; business_name: string; status: string; sponsor_slots: { title: string; events: { name: string; slug: string } | null } | null };

const MOST_ASKS = 50;

export const boardSpots = (state: string | null) => readRows<BoardSpot>("sponsor_board", { p_state: state });

export async function myAsks() {
  const { sb, userId } = await db();
  if (!userId) return { rows: [] as MyAsk[], failed: false };
  const { data, error } = await sb.from("sponsor_asks").select("id,business_name,status,sponsor_slots(title,events(name,slug))").eq("user_id", userId).order("created_at", { ascending: false }).limit(MOST_ASKS);
  return loaded(data as unknown as MyAsk[] | null, error, "sponsor_asks");
}
