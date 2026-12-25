import { FOLLOW_UPS } from "./written-answer.ts";

// Finds what an answer states and nothing it was given says: names, money, years, times and amounts. It reads words, not
// meaning, so it can't tell a mother from a daughter; it does catch a parent, a rule or a number made up from nothing.
const CAPITAL = "[A-Z][\\p{L}\\d'’&.-]*";
const LINK = "(?:of|the|for|to|R|N|n|in|on|a)";
const NAMES = new RegExp(`${CAPITAL}(?: (?:${LINK} )*${CAPITAL})+`, "gu");
// One-word names count only where a parent or a maker is named: "by Chico", "Sire: Leo".
const ONE_WORD = new RegExp(`(?:\\b(?:by|out of|son of|daughter of)|\\b(?:[Ss]ire|[Dd]am):) (${CAPITAL})(?![\\p{L}\\d'’&.-]| ${CAPITAL})`, "gu");
const NUMBERS = /\$?\d[\d,]*(?:\.\d+)?/g;
// "about $110k" is a fair way to say $109,702.
const ROUNDED = /(?:~|\b(?:about|around|roughly|nearly|over|almost|more than) ?)\$?\d[\d,.]*(?:[–-]\$?[\d,.]+)?(?: ?(?:k|million|thousand)\b)?|\$?\d[\d,.]*k\b/gi;
const SMALLEST_NUMBER = 13; // counts, places and steps below this are said in passing
const NEVER_A_NAME_START = new Set("the a an his her its our your my this that these those if in on at for from by and or but so as is are was were what who which when where how why both here no yes not one two three also then she he they it we you".split(" "));

const words = (text: string) => text.toLowerCase().replace(/['’]/g, "").split(/[^\p{L}\d]+/u).filter(Boolean).map((w) => (w.length > 2 ? w.replace(/s$/, "") : w));
const spaced = (list: readonly string[]) => ` ${list.join(" ")} `;
const numberKey = (text: string) => String(Number(text.replace(/[$,]/g, "")));

/** Only what the answer says: no headings, table heads, source numbers, addresses or next questions. */
const statements = (answer: string) => answer.split(FOLLOW_UPS)[0]!
  .replace(/^\s*\|.*\|\s*\n(?=\s*\|[\s:|-]+\|)/gm, "").replace(/^#+ .*$/gm, "")
  .replace(/\]\([^)]*\)/g, "]").replace(/https?:\/\/\S+/g, "").replace(/\[[\d, ]+\]/g, "")
  .replace(/\*\*|__/g, "").replace(/[|()"“”;!?\n]|\. |, | [–—] /g, "$&\n");

function namesIn(text: string): string[] {
  const found = [...text.matchAll(NAMES)].map((m) => m[0]);
  return [...found, ...[...text.matchAll(ONE_WORD)].map((m) => m[1]!)].map((n) => n.replace(/['’]s$|[.'’&-]+$/, ""));
}

/** A name stands when it, or it without a word that only begins or ends the sentence around it, is in what was given. */
function known(name: string, given: string): boolean {
  const all = words(name);
  while (all.length && NEVER_A_NAME_START.has(all[0]!)) all.shift();
  if (!all.length || given.includes(spaced(all))) return true;
  return all.length > 2 && (given.includes(spaced(all.slice(1))) || given.includes(spaced(all.slice(0, -1))));
}

/** Names and numbers in the answer that `givenText` (instructions, question, lookups) does not hold, each once. */
export function unsupported(answer: string, givenText: string): string[] {
  const said = statements(answer);
  const given = givenText.replace(/\\[nrt]/g, " "); // a line break inside a lookup's JSON is not a letter
  const givenWords = spaced(words(given));
  const givenNumbers = new Set((given.match(NUMBERS) ?? []).map(numberKey));
  const names = namesIn(said).filter((name) => !known(name, givenWords));
  const numbers = (said.replace(ROUNDED, "").match(NUMBERS) ?? []).map((n) => n.replace(/,$/, ""))
    .filter((n) => (n.startsWith("$") || n.includes(".") || Number(numberKey(n)) >= SMALLEST_NUMBER) && !givenNumbers.has(numberKey(n)));
  return [...new Set([...names, ...numbers])];
}
