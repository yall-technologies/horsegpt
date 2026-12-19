import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";

export type EventHit = { id: string; name: string; starts_on: string | null; city: string | null; state: string | null };
const HITS = 20;

// Upcoming events by name, to share as a card (Events' table, read as the member sees it).
export async function findEvents(q: string) {
  const sb = await supabaseServer();
  return loadRows<EventHit>(sb.from("events").select("id, name, starts_on, city, state").ilike("name", `%${q.replace(/[%_]/g, "")}%`)
    .is("hidden_at", null).gte("starts_on", new Date().toISOString().split("T")[0] ?? "").order("starts_on").limit(HITS));
}
