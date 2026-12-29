// Time words typed loosely: run together ("lastnight"), letters left out ("ystrday", "wk") or one slip off ("satruday").
// What can only be read one way is written out. What still looks like a time word is handed back, so nobody fills in a day for it.
import { fold, tokens, type Span } from "../words.ts";
import { near } from "../near.ts";
import { DAY_NAMES, MONTH_NAMES } from "./calendar.ts";

const LONG_NAME = 7;
/** Long enough that one slip can't make another common word of them. */
const LONG = ["yesterday", "tomorrow", "tonight", "today", ...DAY_NAMES, "weekend", ...MONTH_NAMES.filter((m) => m.length >= LONG_NAME)];
const UNITS = ["week", "month", "year", "night", "weeks", "months", "years"];
/** Everyday words that hold a time word or sit a slip from one. */
const ORDINARY = new Set(("sturdy sundry sundae sundaes toady tidy everyday weekday weekdays midweek midday midnight someday birthday birthdays payday holiday holidays noonday heyday mayday workday daylight "
  + "knight knights nightly nightmare nightmares nighttime overnight fortnight goodnight nightgown nightlight nightshade weekly biweekly weeklong weekender weeknight weeknights monthly bimonthly monthlong "
  + "yearling yearlings yearly yearlong yearbook yearend yer").split(" "));

const LEADS = "last|lst|past|this|next|nxt|every|each", SHORT_DAY = "mon|tues?|wed|thurs?|fri|sat|sun";
const SMALL = `${LEADS}|the|other|before|after|since|ago|early|late|mid|and|on|in|one|two|three|four|five|six|few|couple|a`;
const WHOLE = `yesterday|today|tomorrow|tonight|weekend|mornings?|mornin|evenings?|afternoons?|noon|nights?|nite|days?|weeks?|wks?|months?|years?|yrs?|${DAY_NAMES.join("|")}|${MONTH_NAMES.filter((m) => m.length > "march".length).join("|")}`;
const JOINED = new RegExp(`^(?:(?:${SMALL}|${WHOLE}|\\d+)+(?:${WHOLE}|ago|before|after)|(?:${LEADS})(?:${SHORT_DAY}))$`);
const PIECE = new RegExp(`${WHOLE}|${SMALL}|${SHORT_DAY}|\\d+`, "g");
const HOLDS_TIME = /night|nite|nght|week|month|year|yest|morrow|.dayz?s?$/;
const FULL: Record<string, string> = { lst: "last", nxt: "next", nite: "night", wk: "week", wks: "weeks", yr: "year", yrs: "years", mornin: "morning" };
const SOUNDED: Record<string, string> = { "2day": "today", "2nite": "tonight", "2night": "tonight", "2morrow": "tomorrow", "2moro": "tomorrow", tonite: "tonight" };

/** Is `short` the word with letters left out? */
function inside(short: string, word: string): boolean {
  let at = 0;
  for (const char of word) if (char === short[at]) at++;
  return at === short.length;
}
const bones = (word: string) => word.replace(/[aeiou]/g, "").replace(/(.)\1+/g, "$1");
/** Only vowels were left out: "thrsdy", "tmrw". "Yday" and "ystd" can be no other word than yesterday. */
const shortened = (word: string, full: string) => word !== full && word[0] === full[0] && inside(word, full)
  && (bones(word) === bones(full) || (full === "yesterday" && (/^ye?st/.test(word) || /^yd.y$/.test(word))));

const SHORTEST = 3;
function written(word: string): string | null {
  if (SOUNDED[word]) return SOUNDED[word]!;
  if (ORDINARY.has(word) || LONG.includes(word) || UNITS.includes(word) || LONG.includes(word.replace(/s$/, ""))) return null;
  if (JOINED.test(word)) return word.match(PIECE)!.map((p) => FULL[p] ?? p).join(" ");
  if (word.length < SHORTEST || !/^\p{L}+$/u.test(word)) return null;
  const fits = LONG.filter((full) => shortened(word, full));
  return fits.length === 1 ? fits[0]! : fits.length ? null : near(word, LONG);
}

const UNIT_LEAD = /(?:\b(?:last|this|next|past|previous|a|each|every|per|couple|few|of|the|two|three|four|five|six)|\d)\s*$/;
/** "Last wk", "2 mnths ago": a unit with its vowels left out, where a unit belongs. "8 yr old" is an age. */
function unit(word: string, before: string, after: string): string | null {
  if (UNITS.includes(word) || ORDINARY.has(word) || !UNIT_LEAD.test(before) || /^\s*-?\s*olds?\b/.test(after)) return null;
  return FULL[word] && UNITS.includes(FULL[word]!) ? FULL[word]! : UNITS.find((full) => shortened(word, full)) ?? null;
}

const WORD = /(?<![\p{L}\d'$#.,/-])[\p{L}\d]+(?![\p{L}\d]|[.,/:]\d)/gu;
/** The message with those words written out. A word in one of `names` is never touched. */
export function spellTimes(message: string, names: ReadonlySet<string>): string {
  const low = fold(message);
  return message.replace(WORD, (said, at: number) => {
    const word = fold(said);
    if (names.has(word)) return said;
    return written(word) ?? unit(word, low.slice(0, at), low.slice(at + said.length)) ?? said;
  });
}

const FAR_LENGTH = 8, SLIPS = 2;
/** Slips between two words, counted no further than needed. */
function slips(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length]!;
}
const KNOWN = new RegExp(`^(?:(?:${WHOLE}|weekends?|tonights?|tomorrows?|yesterdays?|${MONTH_NAMES.join("|")})s?)$`);
const looksLike = (word: string) => !ORDINARY.has(word) && !KNOWN.test(word)
  && (HOLDS_TIME.test(word) || LONG.some((full) => full.length >= FAR_LENGTH && word[0] === full[0] && slips(word, full) <= SLIPS) || LONG.some((full) => shortened(word, full)));

/** Words that look like a day or a stretch of time and were read as neither. */
export const looseTimes = (message: string): (Span & { w: string })[] =>
  tokens(message).map(({ from, to, w }) => ({ from, to, w: w.replace(/'s$/, "") })).filter(({ w }) => looksLike(w));
