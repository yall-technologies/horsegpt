import "server-only";
import { findFacts } from "./find-facts";
import { factSource } from "../domain/fact-source";
import type { Citation } from "../domain/chat-types";

// Before the model starts: fresh saved facts that match every word of the question. When there are enough,
// the answer is written from them (cited to their pages) and the web is searched only for what they leave out.
const BARE_3 = 3;
const BARE_30 = 30;
export async function savedResearchFor(question: string, citations: Citation[]) {
  const facts = (await findFacts(question, BARE_30)) ?? [];
  const strong = facts.filter((f) => f.fresh && f.match >= 1);
  if (strong.length < BARE_3) return null;
  const cite = (label: string, href: string) => {
    const found = citations.find((c) => c.href === href);
    if (found) return found.id;
    const id = citations.length + 1;
    citations.push({ id, label, href });
    return id;
  };
  const lines = strong.map((f) => {
    const from = factSource(f);
    const src = from ? ` [${cite(from.label, from.href)}]` : "";
    const more = f.other_values.length ? ` (another source says: ${f.other_values.join("; ")})` : "";
    return `- ${f.subject} | ${f.field.replace(/_/g, " ")}: ${f.value}${f.unit ? " " + f.unit : ""}${f.as_of ? ` (as of ${f.as_of})` : ""}${more}${src}`;
  });
  return `\nHorseGPT saved research for this question (fresh, checked earlier, each with its source number):\n${lines.join("\n")}\nAnswer from these saved facts first and cite their source numbers. Start the answer with this exact short line: "From HorseGPT's saved research (checked ${strong.map((f) => f.checked).sort().at(-1)})." Call web_search only for something these facts do not cover.`;
}
