import "server-only";
import { db, loaded } from "@core/data/db";

const MOST = 100;
export type Find = {
  id: string; name: string; starts_on: string; venue: string | null; city: string | null; state: string;
  url: string; quote: string; confidence: number; times_seen: number; found_by: "chat" | "job";
};

/** Events the AI read about that staff haven't decided on, soonest first. */
export async function waitingFinds() {
  const { sb } = await db();
  const { data, error } = await sb.from("event_finds").select("id,name,starts_on,venue,city,state,url,quote,confidence,times_seen,found_by").eq("status", "waiting").order("starts_on").limit(MOST);
  return loaded(data as Find[] | null, error, "waitingFinds");
}
