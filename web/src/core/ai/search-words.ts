import { scrubPii } from "./pii-scrub.ts";
import { cleanAnswer } from "./safetyCheck.ts";

const HIDDEN = /\[[^\]]*\]/g;
const MIN_CHARS = 2;

/**
 * What may leave HorseGPT as a web search. The AI knows the member's records, so emails, US-style phone numbers, cards,
 * social security numbers and numbers called a bank account or routing number are taken out first. Other shapes can get
 * through, such as a phone number from another country. Searches are saved for every member to reuse, so this covers that too.
 */
export const searchWords = (queries: string[]): string[] =>
  [...new Set(queries.map((q) => cleanAnswer(scrubPii(q).text).text.replace(HIDDEN, " ").replace(/\s+/g, " ").trim()))]
    .filter((q) => q.length >= MIN_CHARS);
