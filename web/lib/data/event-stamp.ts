import "server-only";
import { supabaseServer } from "@core/supabase/server";

/** Two short marks, "page.board", that change when the event's page or its live board does; null when this member can't open the event. */
export async function eventStamp(eventId: string): Promise<{ stamp: string } | null> {
  const { data, error } = await (await supabaseServer()).rpc("event_live_stamp", { p_event: eventId });
  if (error) console.error("[events] eventStamp:", error.message);
  return data ? { stamp: data as string } : null;
}
