import type { AppManifest } from "@core/manifest";
import { STORE } from "../catalog";

// Social feed: posts, stories, videos, people and what a page shares. Checked by scripts/manifest_check.py in the gate.
// Live values (limits, switches, prompts) are NOT here: they are rows in the database, changed on the admin panel.
export const manifest = {
  id: "social-feed",
  name: "Social feed",
  status: "rebuilt",
  owns: ["follow_suggestions", "social_prefs", "social_lists", "social_list_people", "post_saves", "post_votes", "post_views", "post_edits", "comment_likes", "feed_choices", "follow_contacts"],
  reads: ["comment_cards", "comment_do", "comment_edit", "comment_write", "feed_choice_set", "follow_contact_set", "follows", "group_ask", "group_badges", "group_members", "group_numbers", "group_rules_set", "groups", "my_feed_choices", "my_groups", "my_people", "my_watch_history", "org_members", "page_contacts", "poll_vote", "post_comments", "post_do", "post_keep", "post_tags", "post_write", "posts_publish_due", "posts_seen", "profiles", "social_list_drop", "social_list_put", "social_list_save", "social_lists_leave", "social_numbers", "social_prefs_set", "speaks_for_page", "story_cards", "story_highlight_set", "story_highlights", "story_tray", "story_viewers", "topics_trending", "watch_history_clear"],
  routes: ["/feed", "/feed/[id]", "/feed/[id]/history", "/feed/contacts", "/feed/explore", "/feed/history", "/feed/insights", "/feed/mine", "/feed/new", "/feed/people", "/feed/saved", "/feed/settings", "/feed/stories/[owner]", "/feed/topic/[tag]", "/feed/videos", "/profiles/[slug]/contacts", "/api/posts", "/api/posts/seen"],
  aiTools: [],
  switches: ["app_social_feed", "social_stories", "social_videos", "social_explore", "social_page_posts", "social_schedule", "social_contacts", "social_contact_download", "social_insights"],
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
