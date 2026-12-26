// Thumbs and wrong-answer reports: the choices and shapes shared by the buttons and the actions.
export const WRONG_REASONS = ["wrong", "no_source", "outdated", "unclear", "unsafe", "other"] as const;
export type WrongReason = (typeof WRONG_REASONS)[number];
export type Rating = 1 | -1 | null;
// Which answer. One that just arrived has no id on the screen yet, so it is found by its chat and its words.
export type AnswerRef = { chat: string; id?: string; content: string };
export const RATE_NOTE_MAX = 500;
export const isWrongReason = (v: unknown): v is WrongReason => WRONG_REASONS.includes(v as WrongReason);

type SavedMessage = { id: string; role: string; content: string };
// The newest saved answer with the same words.
export const matchAnswer = (saved: SavedMessage[], content: string): string | null =>
  saved.findLast((m) => m.role === "assistant" && m.content.trim() === content.trim())?.id ?? null;
