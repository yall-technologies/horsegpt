import type { KeyVerdict } from "@core/ai";

const WHY: Record<KeyVerdict, string> = {
  ok: "Answers.",
  payment_due: "Its payment is past due. Update the card on that account.",
  no_credits: "It is out of credits, or has none.",
  key_refused: "Its key was refused. Save a new key.",
  model_missing: "The model it should use is gone. Pick another model.",
  timed_out: "It took too long to answer.",
  failed: "It didn't answer, and gave no reason we know.",
};

/** What Admin reads about one AI account. Never the provider's own words. */
export const aiCheckWords = (result: KeyVerdict): string => WHY[result];
