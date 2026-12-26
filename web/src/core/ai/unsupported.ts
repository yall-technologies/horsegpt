import type { CheckRules } from "./check-rules.ts";
import { FOLLOW_UPS } from "./written-answer.ts";

// Finds what an answer states and nothing it was given says: names, money, years, times and amounts. It reads words, not
// meaning, so it can't tell a mother from a daughter; it does catch a parent, a rule or a number made up from nothing.
const CAPITAL = "[A-Z][\\p{L}\\d'’&.-]*";
const LINK = "(?:of|the|for|to|n|a)";
const NAMES = new RegExp(`${CAPITAL}(?: (?:${LINK} )*${CAPITAL})+`, "gu");
// One-word names count only where a parent or a maker is named: "by Chico", "Sire: Leo".
const ONE_WORD = new RegExp(`(?:\\b(?:by|out of|son of|daughter of)|\\b(?:[Ss]ire|[Dd]am):) (${CAPITAL})(?![\\p{L}\\d'’&.-]| ${CAPITAL})`, "gu");
const NUMBERS = /\$?\d[\d,]*(?:\.\d+)?/g;
// "about $110k" is a fair way to say $109,702.
const ROUNDED = /(?:~|\b(?:about|around|roughly|nearly|over|almost|more than) ?)\$?\d[\d,.]*(?:[–-]\$?[\d,.]+)?(?: ?(?:k|million|thousand)\b)?|\$?\d[\d,.]*k\b/gi;
const words = (text: string) => text.toLowerCase().replace(/['’]/g, "").split(/[^\p{L}\d]+/u).filter(Boolean).map((w) => (w.length > 2 ? w.replace(/s$/, "") : w));
const NEVER_A_NAME_START = new Set(words("to of the a an his her its our your my this that these those if in on at for from by and or but so as is are was were what who which when where how why both here no yes not one two three also then she he they it we you i since according based per under while when after before other another each every"));

const NEXT_QUESTIONS = new RegExp(`${FOLLOW_UPS}.*$`, "gm");
const SOURCE_NUMBER = /\\?"source\\?":\s*\d+/g; // ours, not a fact

const spaced = (list: readonly string[]) => ` ${list.join(" ")} `;
const numberKey = (text: string) => String(Number(text.replace(/[$,]/g, "")));

const BOLD_LINE = /^\s*(?:[-*]|\d+\.)?\s*\*\*([^*\n]+)\*\*:?\s*$/gm;
/** "**What to feed**" only names what comes next. "**45 grams a day**" and "**Sire: Leo**" are the answer itself. */
const SAYS_SOMETHING = /\d|:\s*\S/;

/** Only what the answer says: no headings, table heads, bold labels, source numbers, addresses or next questions. */
const statements = (answer: string) => answer.replace(NEXT_QUESTIONS, "")
  .replace(/^\s*\|.*\|\s*\n(?=\s*\|[\s:|-]+\|)/gm, "").replace(/^#+ .*$/gm, "").replace(BOLD_LINE, (line, label: string) => (SAYS_SOMETHING.test(label) ? line : ""))
  .replace(/\]\([^)]*\)/g, "]").replace(/https?:\/\/\S+/g, "").replace(/\[[\d, ]+\]|\bsources? \d{3}\b(?:(?:,| and) \d{3}\b)*/g, "")
  .replace(/\*\*|__/g, "").replace(/[|()"“”;!?\n]|\. |, | [–—] /g, "$&\n");

function namesIn(text: string): string[] {
  const found = [...text.matchAll(NAMES)].map((m) => m[0]);
  return [...found, ...[...text.matchAll(ONE_WORD)].map((m) => m[1]!)].map((n) => n.replace(/['’]s$|[.'’&-]+$/, ""));
}

type Rules = Pick<CheckRules, "smallestNumber" | "percentNumbers" | "nearWords" | "plainWords" | "doseWords">;
const LONG_ENOUGH = 8; // letters
const SAME_START = 6; // letters: "encephalitis" and "encephalomyelitis"
const sameWord = (a: string, b: string) => a === b || (a.length >= SAME_START && b.startsWith(a.slice(0, SAME_START))) || (a.length > 2 && b.startsWith(a) && b.length > LONG_ENOUGH);
/** Pages run words together ("DamLady Diane", "Ledoux2014"), and say "Hall of Famer and leading sire X" for "Hall of Famer X". */
function nearlyThere(all: readonly string[], given: readonly string[], runTogether: string, near: number): boolean {
  const joined = all.join("");
  if (joined.length >= LONG_ENOUGH && runTogether.includes(joined)) return true;
  const telling = all.filter((w) => !NEVER_A_NAME_START.has(w));
  return telling.length > 1 && given.some((w, i) => sameWord(telling[0]!, w)
    && telling.every((t) => given.slice(Math.max(0, i - near), i + near).some((g) => sameWord(t, g))));
}

/** A name stands when it, or it without a word that only begins or ends the sentence around it, is in what was given. */
function known(name: string, given: string, describes: ReadonlySet<string>): boolean {
  const all = words(name);
  while (all.length && NEVER_A_NAME_START.has(all[0]!)) all.shift();
  if (!all.length || given.includes(spaced(all))) return true;
  if (all.every((w) => describes.has(w) || (all.some((d) => describes.has(d)) && given.includes(spaced([w]))))) return true;
  return all.length > 2 && (given.includes(spaced(all.slice(1))) || given.includes(spaced(all.slice(0, -1))));
}

const PERCENT = 100;
const TENTHS = 10;
const toTenth = (n: number) => Math.round(n * TENTHS) / TENTHS;
const IN_PERCENT = /^[\d.]+(?: ?%| ?(?:to|and|[–-]) ?[\d.]+ ?%| percent)/;
/** Every "a is x percent of b" for a few given numbers: 16.5 of 1,100 pounds is 1.5%. */
function percentages(given: readonly number[], fewEnough: number): Set<number> {
  const real = given.filter((n) => n > 0);
  return new Set(real.length > fewEnough ? [] : real.flatMap((a) => real.filter((b) => b > a).map((b) => toTenth((a / b) * PERCENT))));
}

/** Names and numbers in the answer that `givenText` (instructions, question, lookups) does not hold, each once. */
export function unsupported(answer: string, givenText: string, rules: Rules): string[] {
  const said = statements(answer), describes = new Set(words(rules.plainWords));
  const given = givenText.replace(SOURCE_NUMBER, "").replace(/\\[nrt]/g, " "); // a line break inside a lookup's JSON is not a letter
  const givenList = words(given), givenWords = spaced(givenList), runTogether = givenList.join("");
  const givenNumbers = new Set((given.match(NUMBERS) ?? []).map(numberKey));
  const names = namesIn(said).filter((name) => !known(name, givenWords, describes)).filter((name) => !nearlyThere(words(name), givenList, runTogether, rules.nearWords));
  const shares = percentages([...givenNumbers].map(Number), rules.percentNumbers);
  const units = new Set(rules.doseWords.split(",").map((unit) => unit.trim().toLowerCase()).filter(Boolean));
  /** "8 grams": a dose counts however small the number is. */
  const isDose = (after: string) => units.has(/^(?:\s*(?:[–-]|to|or)\s*[\d.,]+)?[\s-]*(\p{L}+)/u.exec(after)?.[1]?.toLowerCase() ?? "");
  const doses = [...said.matchAll(NUMBERS)].filter((m) => isDose(m.input.slice(m.index + m[0].length))).map((m) => m[0].replace(/,$/, "")).filter((n) => !givenNumbers.has(numberKey(n)));
  const numbers = [...said.replace(ROUNDED, "").matchAll(NUMBERS)].filter((m) => !(shares.size && IN_PERCENT.test(m.input.slice(m.index)) && shares.has(Number(m[0]))) && !(Number(m[0]) < 1 && shares.has(toTenth(Number(m[0]) * PERCENT)))).map((m) => m[0].replace(/,$/, ""))
    .filter((n) => (n.startsWith("$") || n.includes(".") || Number(numberKey(n)) >= rules.smallestNumber) && !givenNumbers.has(numberKey(n)));
  return [...new Set([...names, ...doses, ...numbers])];
}
