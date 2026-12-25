import type { ModelMessage } from "ai";

// What HorseGPT's own software tells the AI about the answer it just wrote. The member never sees these.
const MOST_NAMED = 12;
const SOFTWARE = "Automatic message from HorseGPT's software. The member has not replied, and will only ever see the text you write next, as your first and only answer. So no apology, no \"you're right\", and no word about a check, a correction or an earlier answer.";
const note = (text: string): ModelMessage => ({ role: "user", content: `(${SOFTWARE} ${text})` });

export type Round = { messages: ModelMessage[]; tools: boolean };

/** For an answer from memory alone, or one that only says it will look: look it up, then answer. */
export const lookItUp = (talk: readonly ModelMessage[]): Round => ({
  messages: [...talk, note("Look the member's question up first (saved facts, the rulebooks and results, or the web), then write the full answer from what comes back. If it is only about using HorseGPT, answer from the help you were given.")],
  tools: true,
});

/** For every answer that rests on lookups: read it against them once more. The word OK keeps it as it is. */
export const readAgain = (talk: readonly ModelMessage[], missing: readonly string[]): Round => ({
  messages: [...talk, note([
    "Read your last answer against what the lookups returned, one statement at a time:",
    "1. Is it about this exact horse, person or place? A page also names a horse's mother, grandmother, brothers and sisters, and their foals and winnings are not its own.",
    "2. Do the parents sit in the right place, sire and dam, generation by generation?",
    "3. Is it from the association the member asked about, and a rule in force? Another association's rule, one show's own rules or a proposed change must be called that, or left out.",
    "4. Is it still true today? A horse that died does not stand at stud. An old page's \"now\" is not now.",
    "5. Does the source with that number say it? Nothing from memory, and nothing a lookup returned that you said you could not find.",
    missing.length ? `6. The software did not find these in the lookups: ${missing.slice(0, MOST_NAMED).join("; ")}. Keep one only if a lookup says the same in other words.` : "",
    "If every statement holds, reply with the one word OK. If not, write the whole answer again, corrected, just as complete, with its source numbers. Do not write tool calls.",
  ].filter(Boolean).join("\n"))],
  tools: false,
});
