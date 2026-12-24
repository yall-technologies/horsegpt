import { scrubPii } from "./pii-scrub.ts";
import { cleanAnswer } from "./safetyCheck.ts";

const HIDDEN = /\[[^\]]*\]/g;
const MIN_CHARS = 2;

/**
 * What may leave HorseGPT as a web search. The AI knows the member's records, so emails, phone, card, bank and social
 * security numbers are taken out first. Searches are also saved for every member to reuse, so this covers that too.
 */
export const searchWords = (queries: string[]): string[] =>
  [...new Set(queries.map((q) => cleanAnswer(scrubPii(q).text).text.replace(HIDDEN, " ").replace(/\s+/g, " ").trim()))]
    .filter((q) => q.length >= MIN_CHARS);
