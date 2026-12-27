import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { NEWEST_OF_EACH } from "../config/teen-activity";

export type TeenActivity = { kind: "follows" | "followed_by" | "post" | "comment" | "comment_received" | "group_message" | "group_message_received" | "direct_message" | "direct_message_received" | "money_request" | "money_request_received" | "money_sent" | "money_received"
  | "friend_request" | "friend_request_received" | "folder" | "folder_received" | "part" | "part_received" | "note" | "note_received"; at: string; ref: string | null; detail: string | null };

export async function teenActivity(teen: string) {
  const sb = await supabaseServer(), args = { p_teen: teen, p_limit: NEWEST_OF_EACH };
  const [all, feed] = await Promise.all([loadRows<TeenActivity>(sb.rpc("guardian_teen_activity", args)), loadRows<TeenActivity>(sb.rpc("guardian_feed_activity", args))]);
  return all.state === "error" ? all : { ...all, state: feed.state === "error" ? feed.state : all.state, rows: [...all.rows, ...feed.rows].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)) };
}
