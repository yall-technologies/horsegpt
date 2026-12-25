import type { Citation } from "./chat-types.ts";

// Every page an answer may cite gets a number that starts at 101. A model that counts sources by itself writes [1], [2]
// and [3]: those match no page, so they are taken out instead of pointing the member at the wrong one.
// The member still sees 1, 2, 3: citations.ts renumbers what is left.
export const FIRST_SOURCE = 101;

export type CiteFn = (label: string, href: string) => number;

/** Adds a page to the answer's list once and gives its number. */
export const citer = (citations: Citation[]): CiteFn => (label, href) => {
  const found = citations.find((c) => c.href === href);
  if (found) return found.id;
  const id = FIRST_SOURCE + citations.length;
  citations.push({ id, label, href });
  return id;
};

export const SOURCE_RULE = `\nSource numbers: real source numbers start at ${FIRST_SOURCE}. After a fact, copy the exact "source" number that came with that fact, like [${FIRST_SOURCE}]. Never count sources yourself: [1], [2] and [3] are not real sources and are removed. Cite only the source that says the fact, never the member's own horse or page for something else.`;

// Said beside each question, where a model weighs it most. Without it, a model answering fast fills a gap from memory and
// adds "I couldn't check this" underneath, which still puts a wrong parent or a made-up rule in front of the member.
export const NO_GUESS_RULE = `\nBefore you write: every name, parent, rule, date, time and amount must be in what a lookup returned for this question, or in the records above. If it is not there, leave it out of lists and tables, and say in one plain sentence what you could not find. Never fill a gap from memory and mark it unconfirmed afterwards. If you did not read the rule itself, do not list what it bans or allows: say where the rule is. A horse's foals are only those a page names it as the parent of: a page about it also lists its mother's and grandmother's foals, and those are not its own. A rule belongs to the association whose page it is on: say which one, and never give another association's rule as the answer. If two sources give different numbers, give both with their sources. Horse care, feed, shots and health are looked up too, best from a vet school or a veterinary association: general knowledge is only for what the lookups don't cover, and you say so.`;
