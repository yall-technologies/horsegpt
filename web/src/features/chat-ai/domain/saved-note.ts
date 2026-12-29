import { factSource, type FactPlace } from "./fact-source.ts";
import { searchTerms, TERMS_MAX } from "./fact-terms.ts";
import type { CiteFn } from "./source-numbers.ts";

export type NoteFact = FactPlace & {
  field: string; value: string; unit: string | null; as_of: string | null; fresh: boolean; other_values: string[]; /** Share of the question's words this fact holds. */ match: number;
  /** The question says the whole name this fact is about. */ named: boolean;
};
/** none: the database held nothing at all on the words of the question. */
export type FoundFacts = { facts: readonly NoteFact[]; none: boolean };
/** text goes in the AI's instructions. answers: the facts answer the question, so the first web search is skipped. */
export type SavedNote = { text: string; answers: boolean };

const ENOUGH = 3; // full, fresh matches that answer a question without the web
const CHECKED = "\nHorseGPT's saved research was already checked with the words of this question";
const AGAIN = "For a follow-up, or a name the question leaves out, call saved_facts with the full name.";

const line = (f: NoteFact, cite: CiteFn, dated: boolean) => {
  const from = factSource(f);
  const src = from ? ` [${cite(from.label, from.href)}]` : "";
  const more = f.other_values.length ? ` (another source says: ${f.other_values.join("; ")})` : "";
  const age = dated ? `, checked ${f.checked}${f.fresh ? "" : ", may be out of date"}` : "";
  return `- ${f.subject} | ${f.field.replace(/_/g, " ")}: ${f.value}${f.unit ? " " + f.unit : ""}${f.as_of ? ` (as of ${f.as_of})` : ""}${age}${more}${src}`;
};

/** What HorseGPT already saved about the question, so the AI doesn't spend a whole call asking for it. Only facts about a name the
 *  question says in full, and only with a page to cite. found: null when they couldn't be read, so nothing is claimed about them. */
export function savedNote(question: string, found: FoundFacts | null, cite: CiteFn): SavedNote {
  const nothing = { text: "", answers: false };
  if (!found) return nothing;
  if (found.none) {
    const asked = searchTerms(question).length; // a very long question isn't searched with all of its words, so it proves nothing
    return asked && asked < TERMS_MAX ? { answers: false, text: `${CHECKED} and holds nothing on them. Don't call saved_facts with the same words. ${AGAIN}` } : nothing;
  }
  const named = found.facts.filter((f) => f.named && factSource(f));
  const strong = named.filter((f) => f.fresh && f.match >= 1);
  if (strong.length >= ENOUGH) {
    const lines = strong.map((f) => line(f, cite, false));
    return { answers: true, text: `\nHorseGPT saved research for this question (fresh, checked earlier, each with its source number):\n${lines.join("\n")}\nAnswer from these saved facts first and cite their source numbers. Start the answer with this exact short line: "From HorseGPT's saved research (checked ${strong.map((f) => f.checked).sort().at(-1)})." Call web_search only for something these facts do not cover.` };
  }
  // Only loose matches: they are not given as facts, and the AI may still look with better words.
  if (!named.length) return nothing;
  return { answers: false, text: `${CHECKED}. What it holds on the names in it, each with its source number:\n${named.map((f) => line(f, cite, true)).join("\n")}\nUse one only when it is about exactly the horse, person, event and year asked. Check anything that may be out of date with web_search. If these don't answer the question, go on to the other lookups. ${AGAIN}` };
}
