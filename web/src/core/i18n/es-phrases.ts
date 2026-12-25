// Spanish for lines that carry a number, a name or a date. A whole fixed line is looked up in es-ui.json;
// these patterns cover the rest: {n} is a number, {x} is any words (a horse, a town, a date), kept as they are.
// The Spanish fills its slots in the same order as the English.

export type Phrases = Record<string, string>;
/** Where a line sits: 0 is running text, 1 a heading, link or spoken label, 2 a button. */
export type Place = 0 | 1 | 2;
type Rule = { re: RegExp; es: string; needs: Place };
export type PhraseBook = { exact: Map<string, string>; byFirst: Map<string, Rule[]>; byLast: Map<string, Rule[]> };

const NUMBER = /\d[\d,.]*\d|\d/g;
const SLOT = /\{[nx]\}/g;
const LONGEST = 600;
const SHORT_MONTH = 3;
const FEWEST_FIXED_WORDS = 3;

const MONTHS: Record<string, string> = {
  jan: "enero", feb: "febrero", mar: "marzo", apr: "abril", may: "mayo", jun: "junio",
  jul: "julio", aug: "agosto", sep: "septiembre", oct: "octubre", nov: "noviembre", dec: "diciembre",
};
const DAYS: Record<string, string> = {
  mon: "lunes", tue: "martes", wed: "miércoles", thu: "jueves", fri: "viernes", sat: "sábado", sun: "domingo",
};
const DAY = "(?:(Mon|Tue|Wed|Thu|Fri|Sat|Sun)(?:day|sday|nesday|rsday|urday)?,? )?";
const MONTH = "(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)(uary|ruary|ch|il|e|y|ust|tember|ober|ember)?";
const DATE = new RegExp(`\\b${DAY}${MONTH} (\\d{1,2})(?:,? (\\d{4}))?\\b`, "g");
const MONTH_YEAR = /\b(January|February|March|April|May|June|July|August|September|October|November|December) (\d{4})\b/g;
const DATE_LINE = new RegExp(`^(?:${MONTH_YEAR.source}|${DATE.source})(?: to (?:${DATE.source}|\\d{1,2}(?:, \\d{4})?))?(?= · |, \\d{1,2}:\\d{2} [AP]M$|$)`);

/** "Thursday, December 24" becomes "jueves, 24 de diciembre", "Dec 24, 2026" "24 dic 2026", "May 2026" "mayo de 2026". */
export function spanishDates(text: string): string {
  return text.replace(DATE, (_all, day: string | undefined, month: string, rest: string | undefined, num: string, year: string | undefined) => {
    const name = MONTHS[month.toLowerCase()] ?? month;
    const long = Boolean(rest) || (month === "May" && Boolean(day));
    const date = long ? `${num} de ${name}${year ? ` de ${year}` : ""}` : `${num} ${name.slice(0, SHORT_MONTH)}${year ? ` ${year}` : ""}`;
    return day ? `${DAYS[day.toLowerCase()]}, ${date}` : date;
  }).replace(MONTH_YEAR, (_all, month: string, year: string) => `${MONTHS[month.slice(0, SHORT_MONTH).toLowerCase()]} de ${year}`);
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const firstWord = (s: string) => s.slice(0, s.indexOf(" ") < 0 ? undefined : s.indexOf(" "));
const lastWord = (s: string) => s.slice(s.lastIndexOf(" ") + 1);
const push = (map: Map<string, Rule[]>, key: string, rule: Rule) => map.set(key, [...(map.get(key) ?? []), rule]);

/**
 * How sure the place must be before a pattern counts. Three fixed words are safe anywhere. "Back to {x}" could be
 * something a member wrote, so it needs a heading, link or label. "Open {x}" could be a horse called Open Range,
 * so it needs a button. A pattern that starts with a comma or a dot is the tail of a line of ours, never a message.
 */
function placeNeeded(en: string): Place {
  const fixed = en.replace(SLOT, " ");
  if (/^[,.·)]/.test(en) || (fixed.match(/\p{L}{2,}/gu)?.length ?? 0) >= FEWEST_FIXED_WORDS) return 0;
  return /(?<!\p{L})\p{Ll}{2,}|[:·"“(;]/u.test(fixed) ? 1 : 2;
}

/** Sorts the patterns once, so each line on screen is tried against a handful and not the whole list. */
export function phraseBook(phrases: Phrases): PhraseBook {
  const book: PhraseBook = { exact: new Map(), byFirst: new Map(), byLast: new Map() };
  for (const [en, es] of Object.entries(phrases)) {
    if (!en.includes("{x}") && !/\d/.test(en)) { book.exact.set(en, es); continue; }
    const source = en.split(/(\{[nx]\})/).map((p) => (p === "{x}" ? "(.+?)" : p === "{n}" ? `(${NUMBER.source})` : escape(p))).join("");
    const rule: Rule = { re: new RegExp(`^${source}$`), es, needs: en.includes("{x}") ? placeNeeded(en) : 0 };
    if (!/\{[nx]\}/.test(firstWord(en))) push(book.byFirst, firstWord(en), rule);
    else push(book.byLast, /\{[nx]\}/.test(lastWord(en)) ? "" : lastWord(en), rule);
  }
  return book;
}

const fill = (es: string, parts: string[]) => {
  let i = 0;
  return es.replace(SLOT, () => parts[i++] ?? "");
};

/** The Spanish for a line with a number, name or date in it, or null when no pattern fits. */
export function spanishPhrase(line: string, book: PhraseBook, place: Place): string | null {
  if (line.length > LONGEST) return null;
  const numbers = line.match(NUMBER);
  if (numbers) {
    const es = book.exact.get(line.replace(NUMBER, "{n}"));
    if (es) return fill(es, numbers);
  }
  const rules = [...(book.byFirst.get(firstWord(line)) ?? []), ...(book.byLast.get(lastWord(line)) ?? []), ...(book.byLast.get("") ?? [])];
  for (const rule of rules) {
    const m = rule.re.exec(line);
    // "Open Friday, December 11" is never a horse's name.
    if (m && (rule.needs <= place || m.slice(1).some((part) => DATE_LINE.test(part)))) return fill(rule.es, m.slice(1).map(spanishDates));
  }
  return numbers && DATE_LINE.test(line) ? spanishDates(line).replace(/(\d) to (?=\d|\p{L}+, \d)/u, "$1 a ") : null;
}
