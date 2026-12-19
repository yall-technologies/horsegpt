import "server-only";
import { supabaseService } from "@core/supabase/service";

// Corral's on/off switches, read live from horsegpt.feature_flags (Admin Studio flips them, logged). Members can't
// read that table, so this uses the server key. A missing row or no key reads as off. Cached briefly.
export type SocialSwitch =
  | "social_app" | "social_public_door" | "social_link_reader" | "social_auto_join" | "social_day_one_follows"
  | "social_follower_export" | "social_meet" | "social_live" | "social_console" | "social_review_posts"
  | "social_fundraisers" | "social_rehoming" | "social_stories" | "social_videos_tab" | "social_editor" | "social_remix" | "social_polls" | "social_collabs" | "social_reposts" | "social_friends" | "social_topic_feeds" | "social_hashtags" | "social_hubs" | "social_explore" | "social_map" | "social_local" | "social_checkins" | "social_alerts" | "social_alerts_red_takeover" | "social_group_anonymous" | "social_group_ai" | "social_insights"
  | "social_fan_club" | "social_gifts" | "social_hype" | "social_partnerships" | "social_affiliate_links"
  | "social_live_cohosts" | "social_audio_rooms" | "social_watch_party"
  | "social_challenges" | "social_streaks" | "social_leaderboards" | "social_recap"
  | "social_memories" | "social_context_notes" | "social_ai_captions" | "social_ai_translate" | "social_ai_alt_text" | "social_ai_labels" | "social_ai_answers" | "social_ai_comment_summary" | "social_offline_videos";

const CACHE_MS = 30_000;
let cache: { at: number; on: Set<string> } | null = null;

export async function socialSwitch(key: SocialSwitch): Promise<boolean> {
  if (!cache || Date.now() - cache.at >= CACHE_MS) {
    const sb = supabaseService();
    if (!sb) return false;
    const { data, error } = await sb.from("feature_flags").select("key, enabled").like("key", "social\\_%");
    if (error) return false;
    cache = { at: Date.now(), on: new Set(((data ?? []) as { key: string; enabled: boolean }[]).filter((r) => r.enabled).map((r) => r.key)) };
  }
  return cache.on.has(key);
}
