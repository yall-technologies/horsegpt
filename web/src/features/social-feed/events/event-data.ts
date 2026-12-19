import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";
import type { Done } from "../feed/social-data";

// Corral W44 (S28, change file 20261219112800): RSVP, friends going, invites and the event feed on top of the
// Events app's own event and RSVP rows.
export type Rsvp = "going" | "interested";
export type Summary = { going: number; interested: number; friends_going: string[]; mine: Rsvp | null };
export type EventCard = { id: string; slug: string; name: string; starts_on: string | null; city: string | null; state: string | null };
type Err = { message?: string } | null;
const say = (e: Err) => (/HG_NOT_FOUND/.test(e?.message ?? "") ? "That event isn't open to you." : /duplicate key/.test(e?.message ?? "") ? "Already invited." : "That didn't save. Try again.");

export async function eventCard(id: string): Promise<EventCard | null> {
  const sb = await supabaseServer();
  const r = await loadRows<EventCard>(sb.from("events").select("id,slug,name,starts_on,city,state").eq("id", id).limit(1));
  return r.rows[0] ?? null;
}
export async function summary(id: string): Promise<Summary | null> {
  const sb = await supabaseServer();
  const r = await loadRows<Summary>(sb.rpc("event_rsvp_summary", { p_event: id }));
  return r.rows[0] ?? null;
}
export async function attendees(id: string, limit: number): Promise<Loaded<{ member: string; status: Rsvp }>> {
  const sb = await supabaseServer();
  return loadRows(sb.rpc("event_attendees", { p_event: id, p_limit: limit }));
}
export async function rsvp(id: string, status: Rsvp | null): Promise<Done> {
  const sb = await supabaseServer();
  const { error } = await sb.rpc("social_rsvp", { p_event: id, p_status: status });
  return error ? { ok: false, error: say(error) } : { ok: true, data: null };
}
export async function inviteToEvent(id: string, invitee: string): Promise<Done> {
  const sb = await supabaseServer();
  const { error } = await sb.from("event_invites").insert({ event_id: id, invitee });
  return error ? { ok: false, error: say(error) } : { ok: true, data: null };
}
