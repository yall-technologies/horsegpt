// What one message asks about, read by code: subjects, kinds of care, the stretch of days, and what can't be read.
import { badDates, datesIn, numbersIn, periodsIn, rank, unreadDates, unreadPeriods, type Span } from "../pieces/index.ts";
import { guessKind, type ExpenseKind } from "../../../../../../lib/expense-csv.ts";
import { plainWords } from "../../../../../core/ai/plain-words.ts";
import { addDays, weekday } from "../../../../../../lib/care-dates.ts";
import { SUBJECT_WORDS, TOPIC_WORDS, type Subject, type Topic } from "./words.ts";

export type AskedPeriod = { start: string; end: string; words: string };
export type Asked = {
  subjects: Subject[]; topics: Topic[]; period: AskedPeriod | null; moneyKind: ExpenseKind | null;
  /** Where the period stands, so no other reader takes those words. */
  spans: Span[];
  /** Numbers that are not part of a date. A card only answers when each one is a stock tag. */
  numbers: string[];
  /** A day or a kind that was said but can't be worked out. No card is safe then. */
  unreadable: boolean;
  /** Asks for a run time or a placing, which the ride log has no place for. */
  notStored: boolean;
  /** Several kinds of cost, or one the expense list has no kind for. No total is safe unless a vendor sets it. */
  mixed: boolean;
  /** "More this month than last month": the earlier stretch to hold it against. Only money cards read it. */
  against: AskedPeriod | null;
  /** The message asks. A day in one that only tells something does not carry over to the next. */
  question: boolean;
  /** Asks how it compares with the time before. */
  compares: boolean;
};

export const FOLLOW_OPEN = /^\s*(?:(?:ok|okay|so|well|then)[\s,]+)?(?:and|what about|how about|also|same for|or)\b|^\s*(?:ok|okay)[\s,]/i;
/** Said about a run or a show, not about an appointment. */
const AT_A_RUN = /\b(?:runs?|ran|race|barrels?|jackpot|show|rodeo|class|pattern|clocked?|placed|placings?|what place)\b/i;
/** "Is the Coggins still good for Saturday": the day is a plan, not when it was done. */
const STILL_GOOD = /\b(?:still (?:good|valid|current|ok|okay)|up to date|current on|expired?|out of date|good (?:through|until|till|for))\b/i;
/** "The month before": counted back from the stretch the message before asked about. */
export const ONE_BEFORE = /\b(?:the )?(week|month|year) before(?: that)?\b(?! last)|\bthe (?:preceding|previous|prior) (?:(week|month|year)\b|(?:twelve|12)[- ](month)(?:s\b| period\b))/i;
/** By itself "the last year" is the twelve months up to today. After "this year" it is the one before it. */
export const LAST_ONE = /\bthe last (week|month|year)\b/i;
/** "ok and november?": in a follow-up a month by itself is that month. */
const BARE_MONTH = /\b(?<!(?:in|during|for|of|last|this|next|since) )(january|february|march|april|may|june|july|august|september|october|november|december)\b(?!\s*\d)/i;
/** Asks about what is ahead, so a stretch already past does not carry over to it. */
const AHEAD = /\b(?:due|next|coming up|upcoming|supposed to)\b/i;
/** No card reads run times or placings, and a ride entry with minutes is not an answer to them. */
const COMPARES = /\b(?:more|less|fewer|higher|lower|compared?|up or down)\b.*\b(?:than|to|with)\b|\bmore or less\b|\bcompared?\b/i;
const RUN_TIME = /\bwhat time\b|\bwhat (?:was|were)\b[^?.]*(?<!\b(?:last|first|next|this|that|each|every|any) )\btimes?\b(?! (?:of|to))|\b(?:how fast|clocked?|placed|placings?|what place)\b/i;
const QUESTION = /\?|\bhow (?:much|many|often|long)\b|^\s*(?:(?:ok|okay|so|and|well|hey|now)[\s,]+)*(?:who|what|when|where|which|how|is|are|was|were|did|do|does|has|have|had|any|total|show|list|tell me)\b/i;
const TELLS = /\b(?:i|we|he|she|they)\b/i;
const PAST_IT = /\b(?:ever|before|again|first|last time|since)\b/i;
const FOLLOW_POINT = /\b(?:it|its|that|he|she|they|him|her|hers|his|their|them|that one|those)\b/i;
/** Money that can't be told apart by kind in the expense list. */
const NO_EXPENSE_KIND: Topic[] = ["worm", "fecal", "vaccine", "coggins", "certificate", "medication", "therapy"];
const SPENDING = /\b(?:spend|spent|spending|handed|forked over|cost|costs|paid|pay|bills?|expenses?|blow|blew)\b|\bmoney\b.*\b(?:dropped|drop|gone|go|put|sunk)\b|\b(?:dropped|sunk)\b.*\b(?:money|dollars|bucks)\b|\bhow much (?:did|have) (?:i|we)\b|\bhow much (?:for|on)\b/i;

export const isFollowUp = (message: string) => FOLLOW_OPEN.test(message) || FOLLOW_POINT.test(message);

/** Says when the answer is wanted, not what it is about. */
const AS_OF = /\bas of (?:today|now|right now)\b/gi;
const blank = (message: string, pattern: RegExp) => message.replace(pattern, (said) => " ".repeat(said.length));
/** Words for a stretch of time. One that no reader took into a day or a stretch would be left out of the answer. */
const STRETCH = /\b(?:weeks?|months?|years?|weekends?|decades?|seasons?|recently|lately|nowadays|earlier)\b(?![ -]olds?\b)/gi;
/** "For Saturday" is when it is needed, not when it was done. */
const NEEDED_BY = /\b(?:for|by) (?:the |this |next )?$/i;
/** A shoe that came off is no shoeing. */
const LOST_SHOE = /\b(?:threw|throw|thrown|throws|lost|loses?|pull(?:ed|s)?|sprung|loose|missing)\b[^.?!]{0,25}\bshoes?\b|\bshoes?\b (?:is |was |came |come |fell |has )?(?:off|loose|missing|gone)\b/i;

const matched = <T extends string>(message: string, lists: Partial<Record<T, string[]>>): T[] =>
  rank(message, (Object.keys(lists) as T[]).map((id) => ({ id, words: lists[id] ?? [] }))).map((r) => r.id as T);

/** The kinds of care a message names. */
export const topicsIn = (message: string): Topic[] => matched(message, TOPIC_WORDS);

export function expenseKinds(message: string): ExpenseKind[] {
  const words = plainWords(message).replace(/ sho(?:d|eing|ed) /g, " shoe ").trim().split(" ");
  return [...new Set(words.filter((w) => w !== "other").map(guessKind).filter((k) => k !== "other"))];
}

/** `about`: the subjects the AI named, when the word lists found none. A day then leans the way they do. */
export function readAsk(raw: string, today: string, about: readonly Subject[] = []): Asked {
  const message = blank(raw, AS_OF);
  let subjects: Subject[] = matched(message, SUBJECT_WORDS);
  let topics = topicsIn(message);
  const lean = subjects.includes("calendar") || about.includes("calendar") ? "future" : "past";
  const follow = FOLLOW_OPEN.test(message) && BARE_MONTH.test(message);
  const plan = STILL_GOOD.test(message);
  const all = plan ? [] : follow ? periodsIn(message.replace(BARE_MONTH, "in $1"), today) : periodsIn(message, today);
  // "The day before yesterday" is that day, not yesterday.
  const longer = plan ? [] : datesIn(message, today, lean);
  const periods = all.filter((p) => !longer.some((d) => d.from <= p.from && d.to >= p.to && d.to - d.from > p.to - p.from));
  const month = follow ? BARE_MONTH.exec(message)! : null;
  const days = longer.filter((d) => month || !periods.some((p) => d.from < p.to && p.from < d.to));
  const back = ONE_BEFORE.exec(message), backSpan: Span[] = back && !back[1] ? [{ from: back.index, to: back.index + back[0].length }] : [];
  const spans: Span[] = month ? [{ from: month.index, to: month.index + month[0].length }, ...days, ...backSpan] : [...periods, ...days, ...backSpan];
  const found: AskedPeriod[] = [
    ...periods.map((p) => ({ start: p.start, end: p.end, words: p.words })),
    ...days.map((d) => ({ start: d.day, end: d.day, words: "" })),
  ];
  const spending = SPENDING.test(message);
  const two = COMPARES.test(message) && spending && found.length === 2 && found.every((p) => p.words);
  if (two) found.sort((a, b) => b.start.localeCompare(a.start));
  const runTime = RUN_TIME.test(message), notStored = runTime && AT_A_RUN.test(message);
  let mixed = false;
  const loose = !plan && !ONE_BEFORE.test(message) && [...message.matchAll(STRETCH)].some((m) => !spans.some((s) => s.from <= m.index && m.index < s.to));
  const wanted = topics.length > 0 && !spending && days.some((d) => NEEDED_BY.test(message.slice(0, d.from)));
  const unreadable = loose || wanted || LOST_SHOE.test(message) || (!plan && unreadPeriods(message, today).length > 0) || (runTime && !notStored) || (found.length > 1 && !two) || days.some((d) => !d.sure)
    || (!plan && unreadDates(message, today, lean).some((u) => !periods.some((p) => p.from <= u.from && p.to >= u.to)) || badDates(message, today, lean).length > 0);
  let moneyKind: ExpenseKind | null = null;
  // Runs can be the ride log's or the cattle's.
  if (subjects.includes("rides") && /\b(?:runs?|ran)\b/i.test(message)) subjects = [...subjects, "stock"];
  if (/#\s*\w/.test(message)) subjects = [...subjects, "stock"];
  if (topics.length) subjects = [...subjects, "care"];
  if (spending) {
    const kinds = expenseKinds(message);
    moneyKind = kinds[0] ?? null;
    // Hay and grain are both kinds of feed; a Coggins cost can be found by the words on the expense.
    mixed = kinds.length > 1 || (!kinds.length && topics.some((t) => NO_EXPENSE_KIND.includes(t) && t !== "coggins"));
    subjects = ["money"];
    topics = [];
  } else if (subjects.includes("money") && !subjects.includes("vitals")) {
    // "The hay and vet bills": every kind named has to be in the total, so two are no one total.
    const kinds = expenseKinds(message);
    moneyKind = kinds[0] ?? null;
    mixed = kinds.length > 1;
  }
  // "How much does Dusty weigh" is not about money.
  if (subjects.includes("vitals") && !spending) subjects = subjects.filter((s) => s !== "money");
  return {
    subjects: [...new Set(subjects)], topics, period: found[0] ?? null, moneyKind, spans,
    numbers: numbersIn(message, spans).filter((n) => !(n.value === 1 && n.unit === null)).map((n) => n.raw), unreadable, mixed, against: two ? found[1]! : null,
    notStored, compares: COMPARES.test(message), question: QUESTION.test(message) || subjects.length > 0 && !TELLS.test(message),
  };
}

/** The week, month or year just before a stretch. */
export function oneBefore(unit: string, period: AskedPeriod): AskedPeriod {
  const end = addDays(period.start, -1), words = `the ${unit} before`;
  if (unit === "week") return { start: addDays(period.start, -WEEK_DAYS), end, words };
  return { start: unit === "year" ? `${end.slice(0, YEAR_CHARS)}-01-01` : `${end.slice(0, MONTH_CHARS)}-01`, end, words };
}
const WEEK_DAYS = 7, YEAR_CHARS = 4, MONTH_CHARS = 7;

/** The calendar week, month or year a stretch is, whole or up to today. Null for any other stretch. */
function calendarUnit({ start, end }: AskedPeriod, today: string): string | null {
  const month = end.slice(0, MONTH_CHARS) === start.slice(0, MONTH_CHARS), over = (last: boolean) => last || (end === today && start < end);
  if (start.endsWith("-01-01") && over(end === `${start.slice(0, YEAR_CHARS)}-12-31`)) return "year";
  if (start.endsWith("-01") && over(month && addDays(end, 1).endsWith("-01"))) return "month";
  return weekday(start) === 0 && over(end === addDays(start, WEEK_DAYS - 1)) ? "week" : null;
}

/** "This year ... and the last year?": the one before. "back" = step back, "either" = it could be two stretches, so no answer is safe. */
function lastOne(message: string, before: AskedPeriod | null, today: string): "back" | "either" | null {
  const said = LAST_ONE.exec(message)?.[1]?.toLowerCase(), unit = said && before ? calendarUnit(before, today) : null;
  if (!unit || !before) return null;
  return unit === said && before.start <= today && before.end >= today ? "back" : "either";
}

/** A follow-up takes what it leaves out from the message before it. */
export function withBefore(now: Asked, before: Asked, opens: boolean, message = "", today = ""): Asked {
  const subjects = !now.subjects.length ? before.subjects : opens || !now.topics.length ? [...new Set([...now.subjects, ...before.subjects])] : now.subjects;
  const stepped = ONE_BEFORE.exec(message), twelve = Boolean(stepped?.[3]);
  const last = lastOne(message, before.period, today);
  const back = twelve ? "year" : (last === "back" ? LAST_ONE.exec(message)![1] : stepped?.[1] ?? stepped?.[2])?.toLowerCase();
  // Twelve months counted back from a stretch that is not a whole year would not be a calendar year.
  const uneven = twelve && !(before.period?.start.endsWith("-01-01") && before.period.end === `${before.period.start.slice(0, YEAR_CHARS)}-12-31`);
  // A day told ("he threw a shoe yesterday") is no stretch asked about, and "ever" or "before that" asks past it.
  const kept = AHEAD.test(message) || PAST_IT.test(message) ? null : before.period, told = kept !== null && !before.question && !back;
  const money = subjects.includes("money") && !now.subjects.includes("calendar");
  // "How does that compare with the year before": both totals, side by side.
  const beside = back && before.period && now.compares && money && !uneven ? before.period : null;
  const stretch = beside ?? (back && before.period ? oneBefore(back, before.period) : now.period ?? kept);
  return {
    ...now,
    against: beside ? oneBefore(back!, beside) : now.against,
    subjects: money ? ["money"] : subjects.filter((s) => s !== "money"),
    topics: money ? [] : now.topics.length ? now.topics : before.topics,
    period: stretch,
    moneyKind: money ? now.moneyKind ?? (now.topics.length ? expenseKinds(now.topics.map((t) => TOPIC_WORDS[t][0]!).join(" "))[0] ?? null : before.moneyKind) : null,
    mixed: now.mixed || (!now.topics.length && !now.moneyKind && before.mixed),
    unreadable: now.unreadable || uneven || last === "either" || (!now.period && (before.unreadable || told)),
  };
}

export const followsOn = (message: string, asked: Asked, namedHorse: boolean) =>
  isFollowUp(message) || (!asked.subjects.length && (namedHorse || asked.period !== null));
