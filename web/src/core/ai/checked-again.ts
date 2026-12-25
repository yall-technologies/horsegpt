import type { ModelMessage } from "ai";

// What the AI is told when its answer holds names or numbers that nothing it was given says.
const MOST_NAMED = 12;
const note = (text: string): ModelMessage => ({ role: "user", content: `(Note from HorseGPT, not the member: ${text} Never mention this note.)` });

const LOOK_IT_UP = "you answered my question above without looking anything up, and it states things you were not given. Look it up first (saved facts, the rulebooks and results, or the web), then write the full answer from what comes back. If it is only about using HorseGPT, keep to the help you were given.";
const WRITE_WITHOUT = "these parts of your answer are in nothing you looked up:";
const HOW = "Write the whole answer again, just as complete and with its source numbers. Where a source says it differently, use the source's words. Leave out the rest and say in one plain sentence what you could not find. Do not write tool calls.";

export type Round = { messages: ModelMessage[]; tools: boolean };

/** The next round for an answer that states what it wasn't given: look it up when it never did, else write it without. */
export const checkedAgain = (asked: readonly ModelMessage[], replies: readonly ModelMessage[], missing: readonly string[], looked: boolean): Round => ({
  messages: [...asked, ...replies, note(looked ? `${WRITE_WITHOUT} ${missing.slice(0, MOST_NAMED).join("; ")}. ${HOW}` : LOOK_IT_UP)],
  tools: !looked,
});
