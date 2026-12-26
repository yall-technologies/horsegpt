import "server-only";
import { cache } from "react";
import { readLiveFlag } from "@core/policy/live-flag";
import { liveProviderReady } from "./live-provider";

/** Which of the feed's newer parts are on right now. Streaming from a phone also needs the video service to be set up. */
export const moreSwitches = cache(async () => {
  const [members, live, phone, sets, video, nameless, boosts, notes, map, alerts, help] = await Promise.all([
    readLiveFlag("social_memberships"), readLiveFlag("social_live"), readLiveFlag("social_live_phone"), readLiveFlag("social_podcasts"), readLiveFlag("social_video_tools"), readLiveFlag("social_anonymous"),
    readLiveFlag("social_boosts"), readLiveFlag("social_notes"), readLiveFlag("social_map"), readLiveFlag("social_alerts"), readLiveFlag("social_ai_help"),
  ]);
  return { members, live, phone: live && phone && liveProviderReady(), sets, video, nameless, boosts, notes, map, alerts, help };
});
export type MoreSwitches = Awaited<ReturnType<typeof moreSwitches>>;
