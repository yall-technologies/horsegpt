import "server-only";
import { cache } from "react";
import { readLiveFlag } from "@core/policy/live-flag";

/** Which parts of ClubBarn are on right now. */
export const clubSwitches = cache(async () => {
  const [camps, autofill, aiBook] = await Promise.all([readLiveFlag("club_camps"), readLiveFlag("club_autofill"), readLiveFlag("club_ai_book")]);
  return { camps, autofill, aiBook };
});
