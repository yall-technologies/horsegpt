// horsegpt.feature_flags: on/off switches an admin flips without a deploy. Each says what members see while off.
import type { PolicySpec } from "./types";

const F = "feature_flags" as const;
const B = "boolean" as const;

export const SWITCHES = {
  stop_ai: { table: F, kind: B, owner: "chat-ai", whenOff: "AI answers pause with a plain 'AI is paused' note; the rest of the app works" },
  pause_paid_signups: { table: F, kind: B, owner: "plans-billing", whenOff: "Paid plans can't be bought; Free sign-up still works" },
  free_trials: { table: F, kind: B, owner: "plans-billing", whenOff: "No trial offer on the plans page" },
  promo_codes: { table: F, kind: B, owner: "plans-billing", whenOff: "Checkout hides the promo code box" },
  business_plan: { table: F, kind: B, owner: "plans-billing", whenOff: "Business plan hidden from the plans page" },
  parent_pays_for_child: { table: F, kind: B, owner: "plans-billing", whenOff: "A parent can't buy a plan for a linked child" },
  impersonation: { table: F, kind: B, owner: "admin-support", whenOff: "Support can't view the app as a member" },
  // Corral (social) switches (change file 20261219110000, Phase 3 Track A).
  social_app: { table: F, kind: B, owner: "social-feed", whenOff: "Corral hidden from menus and the store; links say Corral is off right now" },
  social_public_door: { table: F, kind: B, owner: "social-feed", whenOff: "Visitors see Members only for now; members unaffected" },
  social_link_reader: { table: F, kind: B, owner: "social-feed", whenOff: "Links in posts show as plain links" },
  social_auto_join: { table: F, kind: B, owner: "social-feed", whenOff: "Adding a horse joins no programs; existing circles stay" },
  social_day_one_follows: { table: F, kind: B, owner: "social-feed", whenOff: "New members start with no follows" },
  social_follower_export: { table: F, kind: B, owner: "social-feed", whenOff: "Page owners see their follower list but cannot export it" },
  social_meet: { table: F, kind: B, owner: "social-feed", whenOff: "Meet closed for everyone" },
  social_live: { table: F, kind: B, owner: "social-feed", whenOff: "Go live hidden; podcasts still play" },
  social_insights: { table: F, kind: B, owner: "social-feed", whenOff: "Insight screens are hidden; counting goes on." },
  social_group_anonymous: { table: F, kind: B, owner: "social-feed", whenOff: "Owners cannot allow anonymous posts." },
  social_group_ai: { table: F, kind: B, owner: "social-feed", whenOff: "No group AI helpers." },
  social_map: { table: F, kind: B, owner: "social-feed", whenOff: "The map is hidden; lists still show." },
  social_local: { table: F, kind: B, owner: "social-feed", whenOff: "Local is hidden." },
  social_checkins: { table: F, kind: B, owner: "social-feed", whenOff: "Check-ins are hidden and none can be added." },
  social_alerts: { table: F, kind: B, owner: "social-feed", whenOff: "Area alerts are hidden." },
  social_alerts_red_takeover: { table: F, kind: B, owner: "social-feed", whenOff: "Red alerts show as a banner only." },
  social_explore: { table: F, kind: B, owner: "social-feed", whenOff: "Explore is hidden; feed and hubs still work." },
  social_hashtags: { table: F, kind: B, owner: "social-feed", whenOff: "Tags show as plain text." },
  social_hubs: { table: F, kind: B, owner: "social-feed", whenOff: "Hub pages are hidden." },
  social_topic_feeds: { table: F, kind: B, owner: "social-feed", whenOff: "Show more or less of a topic is hidden." },
  social_friends: { table: F, kind: B, owner: "social-feed", whenOff: "Friend requests are off; following still works." },
  social_polls: { table: F, kind: B, owner: "social-feed", whenOff: "No new polls; old ones still show" },
  social_collabs: { table: F, kind: B, owner: "social-feed", whenOff: "No new collab invites" },
  social_reposts: { table: F, kind: B, owner: "social-feed", whenOff: "Repost hidden" },
  social_videos_tab: { table: F, kind: B, owner: "social-feed", whenOff: "Videos tab hidden; videos stay on member pages" },
  social_editor: { table: F, kind: B, owner: "social-feed", whenOff: "Plain upload only" },
  social_remix: { table: F, kind: B, owner: "social-feed", whenOff: "Remix hidden everywhere" },
  social_stories: { table: F, kind: B, owner: "social-feed", whenOff: "Stories tray hidden and no new stories; highlights stay" },
  social_console: { table: F, kind: B, owner: "social-feed", whenOff: "Content console hidden; scheduled items still post" },
  social_review_posts: { table: F, kind: B, owner: "social-feed", whenOff: "Reviews stay reviews (no share as a post)" },
  social_fundraisers: { table: F, kind: B, owner: "social-feed", whenOff: "Fundraisers are read only (no gifts)" },
  social_rehoming: { table: F, kind: B, owner: "social-feed", whenOff: "Rescue and rehoming listings are read only" },
} as const satisfies Record<string, PolicySpec>;
