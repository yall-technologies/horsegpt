import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Corral (social): what this app owns and touches. Checked by scripts/manifest_check.py in the gate (code must match it).
// "reads" is debt: tables of other apps still used directly, switched to their doors as those apps are rebuilt.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "social-feed",
  name: "Social feed",
  status: "moving",
  owns: ["admin_set_official_page", "admin_set_social_audience_default", "admin_social_item_off", "admin_social_telemetry", "apply_day_one_follows", "circle_hides", "circle_people", "communities", "community_join", "community_list", "community_members", "contact_optout_set", "contact_optouts", "follow_contact_set", "follower_contacts", "follower_export", "follows", "fundraiser_donations", "fundraiser_donors", "fundraiser_progress", "fundraisers", "groups", "highlight_items", "highlights", "link_cards", "member_by_handle", "member_card", "member_handles", "member_lookup", "member_no_by_handle", "member_profile", "member_search", "member_search_handles", "mutes", "my_circle_hides", "my_circles", "my_notification_prefs", "my_post_audience", "my_recent_tags", "my_review_requests", "note_list", "note_set", "notification_prefs", "notifications_mark_read", "org_members", "page_search", "podcast_episodes", "post_comments", "post_reactions", "post_tag_hides", "post_tags", "posts", "profile_follow_count", "profile_followers", "profiles", "program_circles", "public_groups_v", "public_pages_v", "public_people_v", "public_posts_v", "rehoming_enquire", "rehoming_enquiries", "rehoming_enquiries_for", "rehoming_listings", "review_post_requests", "review_share_answer", "review_share_request", "scheduled_posts", "social_animal_posts", "social_audience_defaults", "social_comments", "social_field_settings", "social_follow_list", "social_member_prefs", "social_my_mutes", "social_notifications", "social_official_pages", "social_posts", "social_publish_due", "social_relation", "social_unread_count", "stories", "stories_tray", "story_answers", "story_stickers", "story_views", "streams", "team_list", "team_my_request", "team_requests_to_answer", "who_has_me", "who_has_me_follows"],
  reads: ["accounts", "admin_set_flag", "animal_disputes", "animal_leases", "animal_liens", "animal_ties", "animal_transfers", "animals", "audit_log", "donation_confirm", "donation_set_session", "donation_start", "events", "feature_flags", "group_chat_mark_read", "horse_links", "ownership_change_lines", "ownership_changes", "people_history", "photos", "profile_horses", "records", "report_item", "results", "support_ticket_create"],
  routes: ["/admin/social", "/api/cron/social-publish", "/api/posts", "/community", "/community/fundraisers", "/community/fundraisers/[id]", "/community/fundraisers/[id]/edit", "/community/fundraisers/[id]/thanks", "/community/fundraisers/new", "/community/meet", "/community/rescue", "/community/rescue/[id]", "/community/rescue/[id]/edit", "/community/rescue/new", "/feed", "/feed/[id]", "/feed/console", "/feed/new", "/feed/review-requests", "/groups", "/groups/[slug]", "/groups/[slug]/chat", "/groups/new", "/live", "/live/[id]", "/live/new", "/meet", "/members", "/members/[handle]", "/members/[handle]/followers", "/members/[handle]/following", "/p/[handle]", "/p/group/[slug]", "/p/page/[slug]", "/people", "/person", "/person/[slug]", "/posts", "/posts/[id]", "/profiles", "/profiles/[slug]", "/profiles/[slug]/animals/new", "/profiles/[slug]/claim", "/profiles/[slug]/edit", "/profiles/[slug]/followers", "/profiles/[slug]/followers/export", "/profiles/[slug]/people", "/profiles/[slug]/people/[line]", "/profiles/[slug]/people/history", "/profiles/[slug]/people/new", "/profiles/new", "/settings/contact", "/settings/social", "/stories/[owner]", "/stories/new"],
  aiTools: [],
  switches: [],
  emits: [],
  consumes: [],
  store: STORE["social-feed"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
