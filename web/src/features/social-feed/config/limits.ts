import "server-only";
import { liveNumbers } from "@core/policy/live";

// Corral's business limits, read live from the admin panel's settings rows (change file 20261219110030). Code keeps no
// copy of the values: a missing row stops the caller with SettingMissing, never a silent default.
const KEYS = [
  "social_post_max_chars", "social_post_max_files", "social_comment_max_chars", "social_note_max_chars",
  "social_group_name_max", "social_group_about_max", "social_group_post_max", "social_announce_title_max",
  "social_announce_body_max", "social_meet_about_max", "social_meet_min_age", "social_feed_page_size",
  "social_comments_page_size", "social_comments_max", "social_follower_list_max", "social_daily_post_limit",
  "social_daily_report_limit", "social_donation_min_cents", "social_donation_max_cents", "social_post_upload_mb",
  "social_photo_mb", "social_link_card_days", "social_link_wait_seconds", "social_link_cards_per_post",
  "social_trend_days", "social_trend_count", "social_popular_days", "social_popular_count", "social_recent_searches", "social_search_results",
  "social_insights_days",
] as const;

export type SocialLimits = Record<(typeof KEYS)[number], number>;

export function socialLimits(): Promise<SocialLimits> {
  return liveNumbers(KEYS);
}
