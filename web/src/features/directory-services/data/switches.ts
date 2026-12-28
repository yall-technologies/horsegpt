import "server-only";
import { cache } from "react";
import { readLiveFlag } from "@core/policy/live-flag";

/** Which parts of the directory are on right now. Screens leave a part's buttons out while it is off. */
export const bizSwitches = cache(async () => {
  const [quotes, reviews, wants, faves, travelDays, workbooks, deals, sponsored] = await Promise.all([
    readLiveFlag("directory_quotes"), readLiveFlag("directory_reviews"), readLiveFlag("directory_wants"), readLiveFlag("directory_faves"),
    readLiveFlag("directory_travel_days"), readLiveFlag("directory_workbooks"), readLiveFlag("directory_deals"), readLiveFlag("directory_sponsored"),
  ]);
  return { quotes, reviews, wants, faves, travelDays, workbooks, deals, sponsored };
});
export type BizSwitches = Awaited<ReturnType<typeof bizSwitches>>;
