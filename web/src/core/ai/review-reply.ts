import { MARKS, type CheckRules } from "./check-rules.ts";
import { crossedIn, withoutOtherLines } from "./crossed.ts";
import { isFurtherBack } from "./further-back.ts";
import { joinedIn, namesOf } from "./joined-in.ts";
import { numberInWords } from "./number-in-words.ts";
import { denied } from "./parent-roles.ts";
import { quotedParent } from "./quoted-parent.ts";
import { placesOf, sourceWords, type SourceWords } from "./source-words.ts";
import { plain, wordList } from "./words-in.ts";

// Reads what the AI wrote when it checked its own answer: a worklist, a line of ===, then OK or the corrected answer.
const DIVIDER = /^[\s*]*={3,}[\s*]*$/m;
const HOLDS = new RegExp(`^\\W*${MARKS.ok}\\b\\W*$`, "i");
const NO_SOURCE = new RegExp(`\\|\\s*\\W*${MARKS.not_found}\\b`, "i"); // some add a reason after the words
// "OK" or "Here is the corrected answer:" on a line of its own above the answer.
const LEAD_IN = new RegExp(`^(?:\\W*${MARKS.ok}\\b\\W*\\n|[^\\n]{0,40}\\b(?:corrected|revised|rewritten) (?:answer|version)\\b[^\\n]{0,20}\\n)\\s*`, "i");
const SMALLEST_LINE = 3; // cells: what was said, the source number, the words

export type Review = {
  /** The corrected answer, or null when the first one stays. */
  better: string | null;
  /** The worklist: what the answer said, and the source's words for it, or null when it copied none. `notFound` is true when
   *  the AI says there are none, which is more than leaving them out. */
  lines: { said: string; words: string | null; notFound?: boolean }[];
};

type Reading = Pick<CheckRules, "rewriteShare" | "remarkWords">;

/** A corrected answer that opens by telling the member about the check: that first paragraph goes. */
function withoutRemark(text: string, shortest: number, remarkWords: string): string {
  const [first = "", ...rest] = text.split(/\n\s*\n/);
  const left = rest.join("\n\n").trim(), opening = ` ${plain(first).join(" ")} `;
  const remark = wordList(remarkWords).some((w) => opening.includes(` ${w} `));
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
    const notFound = NO_SOURCE.test(line);
    return { said: cells[0] ?? "", notFound, words: notFound || cells.length < SMALLEST_LINE ? null : cells.slice(2).join(" ") };
  });
  return { better: isAnswer && !stray ? verdict : null, lines };
}

const holdsOne = (text: string, wanted: readonly string[]) => { const t = ` ${plain(text).join(" ")} `; return wanted.some((w) => t.includes(` ${w} `)); };

const LONG_WORD = 4; // letters: shorter words tell nothing about what a line says
const LEFT_OUT = /\.{2,}|…|\[[^\]]*\]/; // where a quotation skips words, or a source number stands in it
const FEW = 2; // words: a quotation this short proves nothing

/** Are these words, as the AI copied them, really in the sources? */
export const quoted = (words: string | null, runTogether: string): boolean =>
  !!words && plain(words).length > FEW && words.split(LEFT_OUT).every((piece) => runTogether.includes(plain(piece).join("")));

/** Does the worklist show a source's own words for this name or number? The words must be in a source, and hold the very
 *  same number, in digits or written out, or every longer word of the name. A real sentence with another number shows nothing. */
export function shown(item: string, lines: Review["lines"], given: string): boolean {
  const own = plain(item).join(" "), runTogether = plain(given).join(""), number = /^\$?\d/.test(item) ? Number(item.replace(/[$,]/g, "")) : null;
  const wanted = number === null ? plain(item).filter((word) => word.length >= LONG_WORD) : [String(number), numberInWords(number)].filter(Boolean);
  return lines.some(({ said, words }) => {
    if (!words || !` ${plain(said).join(" ")} `.includes(` ${own} `) || !quoted(words, runTogether)) return false;
    const there = ` ${plain(words).join(" ")} `, holds = (word: string) => there.includes(` ${word} `);
    return number === null ? wanted.length > 0 && wanted.every(holds) : wanted.some(holds);
  });
}

type ParentRules = Pick<CheckRules, "parentWords" | "nearWords" | "skipWords" | "notWords">;

/** Parents and foals that no source joins: the words the AI copied don't stand in a source as a sentence that gives this
 *  horse a parent or foal, and no place in the sources names both horses with a word like "sire" or "by" either. */
export function unprovenParents(lines: Review["lines"], given: string, asked: string, rules: ParentRules): string[] {
  const parent = wordList(rules.parentWords), all = sourceWords(given), runTogether = all.words.join(""), notWords = new Set(wordList(rules.notWords));
  const joins = new Set([...parent.filter((w) => !w.includes(" ")), "by", "out"]);
  const inQuestion = new Set(plain(asked)), verb = new Set(["is", "was"]), before = new Set([...joins, ...verb]);
  const copied = (words: string | null, said: string, pages: SourceWords) => !!words && quotedParent({ said, words, asked, pages, runTogether: pages.words.join(""), joins, near: rules.nearWords, skipWords: new Set(wordList(rules.skipWords)), notWords });
  // "She is also the dam of X", in quotation marks, when no page says it: the proof was invented, so the line proves nothing.
  const madeUp = (words: string | null) => !!words && holdsOne(words, parent) && words.split(LEFT_OUT).map((piece) => plain(piece).join("")).some((piece) => !runTogether.includes(piece));
  /** "X is a sire", about the horse in the question alone, names nobody's parent, and "a foal's pulse" is no horse at all:
   *  a name of one word counts only right after a word like "by", or right before "is". */
  const namesAnother = (said: string) => {
    // "Is WREN the dam of ECHO?" names both horses, and doesn't make it so.
    if (new Set(namesOf(said, joins).map((name) => name.join(" "))).size > 1) return true;
    const all = plain(said), at = (name: string, step: number) => all[all.indexOf(name) + step] ?? "";
    return namesOf(said, joins).some((name) => !name.every((w) => inQuestion.has(w))
      && (name.length > 1 || before.has(at(name[0]!, -1)) || verb.has(at(name[0]!, 1))));
  };
  /** "ECHO is by KITE" gives a parent too, without any of Admin's words. "Owned by KITE" doesn't: "by" has to follow the horse. */
  const saysBy = (said: string) => {
    const all = plain(said), names = namesOf(said, joins);
    return names.some((foal) => placesOf(foal, all).some((at) => {
      let i = at + foal.length;
      if (verb.has(all[i] ?? "")) i += 1;
      return all[i] === "by" && names.some((name) => name !== foal && placesOf(name, all).includes(i + 1));
    }));
  };
  /** "WREN is not the dam of ECHO" gives nobody a parent. */
  const saysNot = (said: string) => { const all = plain(said); return denied(all, 0, all.length, notWords); };
  const crossed = (said: string) => (isFurtherBack(plain(said)) ? null : crossedIn(said, namesOf(said, joins), namesOf(asked, joins), given));
  const shows = (said: string, words: string | null) => {
    const inPedigree = crossed(said);
    if (inPedigree !== null) return inPedigree;
    const pages = sourceWords(withoutOtherLines(given, [...namesOf(said, joins), ...namesOf(asked, joins)]));
    return copied(words, said, pages) || (!madeUp(words) && joinedIn(said, asked, pages, joins, rules.nearWords, notWords));
  };
  return lines.filter(({ said }) => (holdsOne(said, parent) || saysBy(said)) && namesAnother(said) && !saysNot(said))
    .filter(({ said, words }) => !shows(said, words)).map(({ said }) => said);
}

// A name, an amount or a step of a scale can be wrong. "Keep clean water in front of them" is plain good advice.
const CAN_BE_WRONG = /\d|\S \W*\p{Lu}/u;

/** What the AI found no words for and could be wrong, a rule included, except the advice Admin says always stays, such as
 *  when to call the vet. */
export const withoutWords = (lines: Review["lines"], rules: Pick<CheckRules, "keepWords" | "ruleWords">): string[] =>
  lines.filter(({ said, notFound }) => notFound && (CAN_BE_WRONG.test(said) || holdsOne(said, wordList(rules.ruleWords))) && !holdsOne(said, wordList(rules.keepWords))).map(({ said }) => said);

const PARTS_OF_A_LINE = /[\n;()]+|(?<=[.!?,])\s+/;

/** How many parents an answer names that no source joins. To compare two answers with, not to judge one by. */
export const parentDoubts = (answer: string, given: string, asked: string, rules: ParentRules): number =>
  unprovenParents(answer.split(PARTS_OF_A_LINE).map((said) => ({ said, words: null })), given, asked, { ...rules, parentWords: `${rules.parentWords}, by` }).length;

const PIECES = /\n+|(?<=[.!?])\s+/;

const NAME_RUN = /\p{Lu}[\p{L}'’]*(?: \p{Lu}[\p{L}'’]*)*/gu;

/** "Leo is the sire of Leo Bar" needs Leo on its own: a line that only says "Leo Bar" and "Leo Jag" doesn't hold it. */
function holdsLoneName(piece: string, said: string, asked: string): boolean {
  const runs: string[] = said.match(NAME_RUN) ?? [], longer = [...runs, ...(asked.match(NAME_RUN) ?? [])].filter((run) => run.includes(" "));
  const lone = runs.filter((run) => !run.includes(" ") && longer.some((other) => other.split(" ").includes(run)));
  const there: string[] = piece.match(NAME_RUN) ?? [];
  return lone.every((name) => !piece.includes(name) || there.includes(name));
}

/** Does this piece of an answer say it? It has to hold every name and number of the statement, or, where that is too
 *  little to go by, every longer word. A list under a heading leaves out the horse it is about, so names from the question don't count. */
function saysIt(piece: string, said: string, asked: string): boolean {
  const has = new Set(plain(piece)), inQuestion = new Set(plain(asked));
  const names = plain((said.match(/\p{Lu}[\p{L}'’]*|\d[\d,.]*/gu) ?? []).join(" "));
  const all = names.filter((name) => !inQuestion.has(name));
  // "Score 3 is thin": a capital that only starts the sentence is no name, when enough is left without it.
  const own = all.length > 2 && !/^\W*\p{L}+ \p{Lu}/u.test(said) && all[0] === plain(said)[0] ? all.slice(1) : all;
  const telling = own.length > 1 ? own : names.length > 1 ? names : plain(said).filter((word) => word.length >= LONG_WORD || /\d/.test(word));
  return telling.length > 1 && telling.every((word) => has.has(word)) && holdsLoneName(piece, said, asked);
}

/** Does the answer still say it? */
export const stillSays = (answer: string, said: string, asked = ""): boolean => answer.split(PIECES).some((piece) => saysIt(piece, said, asked));

const LIST_ITEM = /^\s*(?:[-*|]|\d+\.)\s/;

/** The answer without the lines that say any of these, for what the AI was told to take out and kept. The first thing it
 *  says stays, because that is the answer itself: left without it, the rest makes no sense. A list item that loses its
 *  opening goes as a whole ("Skipping this means..." points at nothing), except advice Admin says always stays. */
export function withoutSaying(answer: string, all: readonly string[], asked: string, keepWords = ""): string {
  let first = true;
  const always = wordList(keepWords);
  return answer.split("\n").map((line) => {
    const pieces = line.split(PIECES), isItem = LIST_ITEM.test(line);
    let opened = true;
    const kept = pieces.filter((piece, i) => {
      const speaks = first && /[\p{L}]/u.test(piece) && !/^\s*#|:\W*$/.test(piece); // no heading, and no "Here they are:"
      if (speaks) first = false;
      const stays = (speaks && !LIST_ITEM.test(piece)) || !all.some((said) => saysIt(piece, said, asked));
      if (!stays && !pieces.slice(0, i).some((before) => /[\p{L}]/u.test(before))) opened = false;
      return stays && (opened || !isItem || holdsOne(piece, always));
    });
    return kept.length === pieces.length ? line : kept.some((piece) => /[\p{L}]/u.test(piece)) ? kept.join(" ") : null;
  }).filter((line) => line !== null).join("\n");
}
