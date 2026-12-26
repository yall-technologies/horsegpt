import { MARKS, type CheckRules } from "./check-rules.ts";
import { joinedIn } from "./joined-in.ts";
import { plain } from "./words-in.ts";

// Reads what the AI wrote when it checked its own answer: a worklist, a line of ===, then OK or the corrected answer.
const DIVIDER = /^[\s*]*={3,}[\s*]*$/m;
const HOLDS = new RegExp(`^\\W*${MARKS.ok}\\b\\W*$`, "i");
const NO_SOURCE = new RegExp(`\\|\\s*\\W*${MARKS.not_found}\\W*$`, "i");
// "OK" or "Here is the corrected answer:" on a line of its own above the answer.
const LEAD_IN = new RegExp(`^(?:\\W*${MARKS.ok}\\b\\W*\\n|[^\\n]{0,40}\\b(?:corrected|revised|rewritten) (?:answer|version)\\b[^\\n]{0,20}\\n)\\s*`, "i");
const SMALLEST_LINE = 3; // cells: what was said, the source number, the words

export type Review = {
  /** The corrected answer, or null when the first one stays. */
  better: string | null;
  /** The worklist: what the answer said, and the source's words for it, or null when the AI found none. */
  lines: { said: string; words: string | null }[];
};

type Reading = Pick<CheckRules, "rewriteShare" | "remarkWords">;

/** A corrected answer that opens by telling the member about the check: that first paragraph goes. */
function withoutRemark(text: string, shortest: number, remarkWords: string): string {
  const [first = "", ...rest] = text.split(/\n\s*\n/);
  const left = rest.join("\n\n").trim(), opening = ` ${plain(first).join(" ")} `;
  const remark = remarkWords.split(",").map((w) => plain(w).join(" ")).filter(Boolean).some((w) => opening.includes(` ${w} `));
  return remark && left.length >= shortest ? left : text;
}

/** A reply that holds the whole answer twice keeps one. */
function onlyOnce(text: string): string {
  const parts = text.split(/\n\s*\n/), half = parts.length / 2;
  const said = (from: number, to: number) => plain(parts.slice(from, to).join(" ")).join(" ");
  return parts.length > 1 && Number.isInteger(half) && said(0, half) === said(half, parts.length) ? parts.slice(0, half).join("\n\n") : text;
}

export function reviewReply(reply: string, answer: string, rules: Reading): Review {
  const parts = reply.split(DIVIDER);
  const list = parts.length > 1 ? parts[0]!.split("\n").filter((line) => line.includes("|")) : [];
  let verdict = parts.slice(parts.length > 1 ? 1 : 0).join("\n").trim();
  const holds = HOLDS.test(verdict);
  while (LEAD_IN.test(verdict)) verdict = verdict.replace(LEAD_IN, "");
  const shortest = answer.length * rules.rewriteShare;
  verdict = onlyOnce(withoutRemark(verdict, shortest, rules.remarkWords));
  const isAnswer = !holds && verdict.length >= shortest;
  // A worklist that never got to its verdict is not an answer.
  const stray = parts.length === 1 && verdict.split("\n").some((line) => NO_SOURCE.test(line));
  const lines = list.map((line) => {
    const cells = line.replace(/^\s*(?:[-*]|\d+\.)?\s*\|?/, "").replace(/\|\s*$/, "").split("|").map((c) => c.trim());
    return { said: cells[0] ?? "", words: NO_SOURCE.test(line) || cells.length < SMALLEST_LINE ? null : cells.slice(2).join(" ") };
  });
  return { better: isAnswer && !stray ? verdict : null, lines };
}

const holdsOne = (text: string, wanted: readonly string[]) => { const t = ` ${plain(text).join(" ")} `; return wanted.some((w) => t.includes(` ${w} `)); };

/** Parents and foals that no source joins: the words the AI copied are not one unbroken piece of a source that holds a word
 *  like "sire" or "by", and no place in the sources names both horses with such a word either. */
export function unprovenParents(lines: Review["lines"], given: string, asked: string, rules: Pick<CheckRules, "parentWords" | "nearWords">): string[] {
  const parent = rules.parentWords.split(",").map((w) => plain(w).join(" ")).filter(Boolean);
  const pages = plain(given), runTogether = pages.join("");
  const joins = new Set([...parent.filter((w) => !w.includes(" ")), "by", "out"]);
  const copied = (words: string | null) => !!words && holdsOne(words, [...parent, "by"]) && runTogether.includes(plain(words).join(""));
  return lines.filter(({ said }) => holdsOne(said, parent))
    .filter(({ said, words }) => !copied(words) && !joinedIn(said, asked, pages, joins, rules.nearWords)).map(({ said }) => said);
}

/** Does the answer still say it? True when one sentence or line of it holds every name and number of the statement. */
export function stillSays(answer: string, said: string): boolean {
  const names = plain((said.match(/\p{Lu}[\p{L}'’]*|\d[\d,.]*/gu) ?? []).join(" "));
  if (names.length < 2) return false;
  return answer.split(/\n+|(?<=[.!?])\s+/).some((part) => { const has = new Set(plain(part)); return names.every((name) => has.has(name)); });
}
