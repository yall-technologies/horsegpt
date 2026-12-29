import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows, type Loaded } from "@core/data/safe";

// Meet horse people (18+ only, off by default). The age rule lives in the database: meet_status() answers
// 'not_allowed' for anyone under 18 or with no age on file, and the page then shows nothing.
// Backend: supabase/migrations/20261217020000_horsegpt_wave5_groups.sql.

export type MeetStatus = {
  status: "not_allowed" | "off" | "on"; about: string | null; looking_for: string[] | null; disciplines: string | null; state: string | null;
};
export type MeetCard = {
  user_id: string; display_name: string; about: string | null; looking_for: string[]; disciplines: string | null; state: string | null;
};
export type MeetMatch = { user_id: string; display_name: string; about: string | null; looking_for: string[]; state: string | null; matched_at: string };

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<Loaded<T>> {
  const sb = await supabaseServer();
  return loadRows<T>(sb.rpc(fn, args));
}

export const meetStatus = () => rpc<MeetStatus>("meet_status");
export const meetCards = () => rpc<MeetCard>("meet_cards", { p_limit: 20 });
export const meetMatches = () => rpc<MeetMatch>("meet_matches");

/** My own saved card, on or off. None for a member who never joined, and none while staff have it hidden for review. */
export async function myMeetCard(): Promise<{ is_on: boolean } | null> {
  const sb = await supabaseServer();
  const me = (await sb.auth.getUser()).data.user?.id;
  if (!me) return null;
  return (await loadRows<{ is_on: boolean }>(sb.from("meet_profiles").select("is_on").eq("user_id", me).is("hidden_at", null))).rows[0] ?? null;
}
