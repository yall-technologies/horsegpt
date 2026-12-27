import "server-only";
import { supabaseServer } from "@core/supabase/server";
import { loadRows } from "@core/data/safe";
import { NEWEST_OF_EACH } from "../config/teen-activity";

export type TeenActivity = { kind: "follows" | "followed_by" | "post" | "comment" | "comment_received" | "group_message" | "group_message_received" | "direct_message" | "direct_message_received" | "money_request" | "money_request_received" | "money_sent" | "money_received"
  | "trip_share" | "trip_share_received" | "trip_checkin" | "trip_checkin_received" | "haul_request" | "haul_request_received" | "haul_post" | "haul_review" | "haul_review_received" | "stop_review"; at: string; ref: string | null; detail: string | null };

export async function teenActivity(teen: string) {
  return loadRows<TeenActivity>((await supabaseServer()).rpc("guardian_teen_activity", { p_teen: teen, p_limit: NEWEST_OF_EACH }));
}
