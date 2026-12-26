import "server-only";
import { cache } from "react";
import { readLiveFlag } from "@core/policy/live-flag";

/** Which parts of the feed are on right now. Screens leave a part's buttons out while it is off. */
export const feedSwitches = cache(async () => {
  const [stories, videos, explore, pagePosts, schedule, contacts, download, insights] = await Promise.all([
    readLiveFlag("social_stories"), readLiveFlag("social_videos"), readLiveFlag("social_explore"), readLiveFlag("social_page_posts"),
    readLiveFlag("social_schedule"), readLiveFlag("social_contacts"), readLiveFlag("social_contact_download"), readLiveFlag("social_insights"),
  ]);
  return { stories, videos, explore, pagePosts, schedule, contacts, download, insights };
});
export type FeedSwitches = Awaited<ReturnType<typeof feedSwitches>>;
