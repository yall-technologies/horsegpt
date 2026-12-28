/** Why somebody wants to see a horse's records. They pick one; they can't write words of their own. */
export const ASK_REASONS = {
  buying: { label: "I'm thinking of buying this horse", owner: "Thinking of buying" }, vet: { label: "I'm this horse's vet", owner: "Says they're the vet" },
  trainer: { label: "I train or ride this horse", owner: "Trains or rides this horse" }, breeding: { label: "I'm thinking of breeding to this horse", owner: "Thinking of breeding" }, other: { label: "Something else", owner: "Didn't say why" },
} as const;
export type AskReason = keyof typeof ASK_REASONS;
export const isAskReason = (v: unknown): v is AskReason => typeof v === "string" && v in ASK_REASONS;
export type AskStatus = "waiting" | "yes" | "no";
export const STATUS_WORDS: Record<AskStatus, string> = { waiting: "Waiting for the owner", yes: "The owner said yes", no: "The owner said no" };
