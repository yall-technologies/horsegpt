import "server-only";
import { searchTerms } from "../domain/fact-terms";
import { everyWord, type RuleRow } from "../domain/rules-note";
import type { Sb } from "../domain/tool-ctx";

const PARTS = 3;
const WORDS_MIN = 2; // one common word fits too many pages

/** Rulebook parts that hold every word of the question. */
export async function rulesFor(sb: Sb, question: string): Promise<RuleRow[]> {
  if (searchTerms(question).length < WORDS_MIN) return [];
  const { data, error } = await sb.rpc("knowledge_search", { p_q: everyWord(question), p_limit: PARTS });
  if (error) { console.error("rulebook read", error.message); return []; }
  return (data ?? []) as RuleRow[];
}
