// Plain words for each line in a claim's history (horsegpt.data_fix_events.action).
const WORDS: Record<string, string> = {
  filed: "Claim filed", question: "Sent as a question to whoever added it", in_review: "Reviewers started checking", vote: "A reviewer voted",
  open: "Opened again", accepted: "Decided: agreed", done: "Decided: record corrected", rejected: "Decided: not enough to change it", decided: "Decided",
  appealed: "Appeal filed", appeal_filed: "Appeal filed", withdrawn: "Withdrawn",
  producer_reply: "The producer replied", producer_agree: "The producer agreed", producer_disagree: "The producer disagreed", producer_note: "The producer left a note",
};
const PROOF_CHANGED = "The proof was looked at again";
const CHANGED = "Updated";

export function claimHistoryWords(action: string): string {
  return WORDS[action] ?? (action.startsWith("trust_") ? PROOF_CHANGED : CHANGED);
}

/** An appeal's note holds the new claim's id, which means nothing to a reader. */
export const claimHistoryNote = (action: string, note: string | null) => (action === "appealed" ? null : note);
