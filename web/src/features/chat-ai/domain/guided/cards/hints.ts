// Words the subject lists do not know that still tell what a question is about. With one of them, and no other unknown word,
// the AI only chooses between the subjects it points to. Without, the AI's guess is asked back to the member first.
import { fold, tokens, type Span } from "../pieces/index.ts";
import { THEMES, type Theme } from "./subjects.ts";

const HINTS: [RegExp, string[]][] = [
  [/\b(?:pills?|tablets?|paste|doses?|dosages?|dosed|dosing|bute|banamine|antibiotics?|prescriptions?|prescribed|rx)\b/g, ["medicine"]],
  [/\b(?:grain|hay|pellets?|scoops?)\b/g, ["feed"]],
  [/\b(?:heavy|heavier|heaviest)\b/g, ["vitals"]],
  [/\b(?:chores?|agenda|lined up)\b/g, ["calendar"]],
  [/\b(?:blacksmith|shoer|barefoot)\b/g, ["feet"]],
  [/\b(?:immuni[sz]ed|immuni[sz]ations?|jabs?|inoculated|inoculations?)\b/g, ["shots"]],
  [/\b(?:parasites?)\b/g, ["worming"]],
  [/\b(?:diagnosed|diagnosis)\b/g, ["vet"]],
  [/\b(?:pedigree|bloodlines?|birthday)\b/g, ["details"]],
];
/** After a horse: "what's Boots on right now", "is he taking anything". Medicine first, since feed has words of its own. */
const ON = /^(?:'s)? (?:still )?(?:on\b(?=\s*(?:right now|now|currently|these days|at the moment|anything|and how much|[?.!]|$))|(?:still )?(?:take|takes|taking)\b)/;
const LEADS_ON = /\b(?:what|which|anything)\b/;

/** What the records have no place for. It may still be written in a note, so it is only ever looked for by its word. */
const NO_PLACE = /\b(?:insured|insurance|insure|policy|policies|deductible|premium|premiums)\b/;
export const noPlace = (message: string) => NO_PLACE.test(fold(message));

const leaves = THEMES.flatMap((t) => t.parts ?? [t]);

/** The subjects these words point to, and the unknown words they account for. */
export function hinted(message: string, horses: readonly Span[]): { themes: Theme[]; words: Set<string> } {
  const low = fold(message), ids = new Set<string>(), words = new Set<string>();
  for (const [re, to] of HINTS) {
    for (const [said] of low.matchAll(re)) { for (const t of tokens(said)) words.add(t.w); for (const id of to) ids.add(id); }
  }
  if (LEADS_ON.test(low) && horses.some((h) => ON.test(low.slice(h.to)))) { ids.add("medicine"); ids.add("feed"); }
  return { themes: leaves.filter((t) => ids.has(t.id)), words };
}

const MEAN = "I'm not sure I follow. Are you asking about this: ";
/** The AI's guess at the subject, asked back. Nothing is stored: a yes is read together with this line. */
export const askBack = (theme: Theme) => `${MEAN}"${theme.text}"?`;
const YES = /^\s*(?:yes|yep|yeah|yup|sure|right|correct|exactly|i am|that's it|that one)(?:[,.]? (?:please|i am|it is|that's right|that's it))?[.!]*\s*$/i;
/** The subject a yes agrees to, or undefined when this is not a yes to that question. */
export const agreed = (reply: string, asked: string): Theme | undefined =>
  (YES.test(reply) && asked.startsWith(MEAN) ? leaves.find((t) => askBack(t) === asked) : undefined);

/** Says how a question with unknown words in it was read, so an answer to something else is plain to see. */
export const readAs = (asks: string, text: string) => `I read that as "${asks}" ${text}`;
