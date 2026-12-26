import "server-only";
import { cache } from "react";
import { readLiveFlag } from "@core/policy/live-flag";

/** Which parts of Learn are on right now. Screens leave a part out while it is off; the database refuses it too. */
export const learnSwitches = cache(async () => {
  const [talk, reviews, certificates, streaks, live, assign, helper, write] = await Promise.all([
    readLiveFlag("learn_talk"), readLiveFlag("learn_reviews"), readLiveFlag("learn_certificates"), readLiveFlag("learn_streaks"),
    readLiveFlag("learn_live"), readLiveFlag("learn_assign"), readLiveFlag("learn_ai_helper"), readLiveFlag("learn_ai_write"),
  ]);
  return { talk, reviews, certificates, streaks, live, assign, helper, write };
});
