import "server-only";
import { cache } from "react";
import { readLiveFlag } from "@core/policy/live-flag";

/** Which parts of the studio are on right now. */
export const studioSwitches = cache(async () => {
  const [offers, questions, kits, aiAnswers] = await Promise.all([readLiveFlag("page_offers"), readLiveFlag("page_questions"), readLiveFlag("promo_kits"), readLiveFlag("studio_ai_answers")]);
  return { offers, questions, kits, aiAnswers };
});
