import "server-only";
import { cache } from "react";
import { readLiveFlag } from "@core/policy/live-flag";

/** Which parts of Horse Health are on right now. Screens leave a part's buttons out while it is off. */
export const healthSwitches = cache(async () => {
  const [links, asks, openGroups, watch] = await Promise.all([
    readLiveFlag("health_share_links"), readLiveFlag("health_ask_access"), readLiveFlag("health_open_groups"), readLiveFlag("health_watch"),
  ]);
  return { links, asks, openGroups, watch };
});
