import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Social feed: posts, stories, videos, people and what a page shares. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "social-feed",
  name: "Social feed",
  status: "rebuilt",
  owns: ["follow_suggestions", "social_prefs", "social_lists", "social_list_people", "post_saves", "post_votes", "post_views", "post_edits", "comment_likes", "feed_choices", "follow_contacts", "post_extras", "post_people", "post_lives", "post_sets", "post_set_items", "post_set_people", "friend_asks", "post_notes", "post_note_votes", "post_boosts", "social_links", "social_days"],
  reads: ["break_set", "comment_cards", "comment_do", "comment_edit", "comment_write", "day_add", "feed_choice_set", "follow_contact_set", "follows", "friend_ask", "group_ask", "group_badges", "group_keep", "group_members", "group_more_set", "group_numbers", "group_rules_set", "groups", "life_moments", "link_list", "links_save", "live_do", "live_replay_set", "live_stream_set", "map_spots", "membership_card", "my_feed_choices", "my_friend_asks", "my_groups", "my_people", "my_places", "my_time", "my_watch_history", "near_now", "note_cards", "note_do", "note_write", "org_members", "page_contacts", "poll_vote", "post_boost", "post_comments", "post_do", "post_keep", "post_part", "post_tags", "post_write", "post_write_more", "posts_publish_due", "posts_seen", "profiles", "set_cards", "set_drop", "set_person", "set_put", "set_save", "social_list_drop", "social_list_put", "social_list_save", "social_lists_leave", "social_numbers", "social_prefs_set", "speaks_for_page", "story_cards", "story_highlight_set", "story_highlights", "story_tray", "story_viewers", "topics_trending", "watch_history_clear"],
  routes: ["/feed", "/feed/[id]", "/feed/[id]/beside", "/feed/[id]/history", "/feed/[id]/keep", "/feed/alerts", "/feed/ask", "/feed/contacts", "/feed/explore", "/feed/history", "/feed/insights", "/feed/lives", "/feed/map", "/feed/mine", "/feed/new", "/feed/people", "/feed/recommended", "/feed/saved", "/feed/sets", "/feed/sets/[id]", "/feed/settings", "/feed/sound/[id]", "/feed/stories/[owner]", "/feed/topic/[tag]", "/feed/videos", "/profiles/[slug]/contacts", "/api/posts", "/api/posts/live", "/api/posts/map", "/api/posts/seen"],
  aiTools: [],
  switches: ["app_social_feed", "social_stories", "social_videos", "social_explore", "social_page_posts", "social_schedule", "social_contacts", "social_contact_download", "social_insights", "social_memberships", "social_live", "social_live_phone", "social_podcasts", "social_video_tools", "social_anonymous", "social_boosts", "social_notes", "social_map", "social_alerts", "social_ai_help"],
  emits: [],
  consumes: [],
  ownedNodeTypes: ["post_media_content"],
  consumedNodeTypes: ["person"],
  emittedEvents: [],
  graphPathways: ["social_post"],
  store: STORE["social-feed"],
  capabilities: [],
  panels: [],
} as const satisfies AppManifest;
