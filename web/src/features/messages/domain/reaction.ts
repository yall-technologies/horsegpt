// One reaction chip under a message: the emoji, how many members used it, and whether I did.
export type Reaction = { emoji: string; count: number; mine: boolean };

// The quick row in the actions sheet; any other emoji can be typed.
export const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "🙏", "🐴"] as const;

const isReaction = (x: unknown): x is Reaction =>
  typeof x === "object" && x !== null && typeof (x as Reaction).emoji === "string" && typeof (x as Reaction).count === "number";

export const toReactions = (x: unknown): Reaction[] =>
  Array.isArray(x) ? x.filter(isReaction).map((r) => ({ emoji: r.emoji, count: r.count, mine: Boolean(r.mine) })) : [];
