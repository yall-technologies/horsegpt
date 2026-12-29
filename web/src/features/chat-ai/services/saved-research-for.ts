import "server-only";
import { findFacts, type SavedFact } from "./find-facts";
import { factSource } from "../domain/fact-source";
import { citer } from "../domain/source-numbers";
import type { Citation } from "../domain/chat-types";

// Before the model starts: fresh saved facts that match every word of the question. When there are enough,
// the answer is written from them (cited to their pages) and the web is searched only for what they leave out.
const PARENTS = ["sire", "dam"];
const BARE_3 = 3;
const BARE_30 = 30;
// A question about one parent often gets both in the answer, so the other one is read too instead of remembered.
async function otherParents(strong: SavedFact[]): Promise<SavedFact[]> {
  const horses = [...new Set(strong.filter((f) => PARENTS.includes(f.field)).map((f) => f.subject))].slice(0, BARE_3);
  const found = await Promise.all(horses.map(async (horse) => {
    const missing = PARENTS.filter((p) => !strong.some((f) => f.subject === horse && f.field === p));
    if (!missing.length) return [];
    const facts = (await findFacts(`${horse} ${missing.join(" ")}`, BARE_30)) ?? [];
    return facts.filter((f) => f.fresh && f.subject.toLowerCase() === horse.toLowerCase() && missing.includes(f.field));
  }));
  return found.flat();
}

export async function savedResearchFor(question: string, citations: Citation[]) {
  const facts = (await findFacts(question, BARE_30)) ?? [];
  const strong = facts.filter((f) => f.fresh && f.match >= 1);
  if (strong.length < BARE_3) return null;
  const cite = citer(citations);
  const lines = [...strong, ...(await otherParents(strong))].map((f) => {
    const from = factSource(f);
    const src = from ? ` [${cite(from.label, from.href)}]` : "";
    const more = f.other_values.length ? ` (another source says: ${f.other_values.join("; ")})` : "";
    return `- ${f.subject} | ${f.field.replace(/_/g, " ")}: ${f.value}${f.unit ? " " + f.unit : ""}${f.as_of ? ` (as of ${f.as_of})` : ""}${more}${src}`;
  });
  return `\nHorseGPT saved research for this question (fresh, checked earlier, each with its source number):\n${lines.join("\n")}\nAnswer from these saved facts first and cite their source numbers. Start the answer with this exact short line: "From HorseGPT's saved research (checked ${strong.map((f) => f.checked).sort().at(-1)})." Call web_search only for something these facts do not cover.`;
}
