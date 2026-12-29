// What one message asks about, read by code: subjects, kinds of care, the stretch of days, and what can't be read.
import { badDates, datesIn, numbersIn, periodsIn, rank, unreadDates, type Span } from "../../../../../core/ai/guided/index.ts";
import { guessKind, type ExpenseKind } from "../../../../../../lib/expense-csv.ts";
import { plainWords } from "../../../../../core/ai/plain-words.ts";
import { addDays } from "../../../../../../lib/care-dates.ts";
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
  /** Asks how it compares with the time before. */
  compares: boolean;
};

export const FOLLOW_OPEN = /^\s*(?:(?:ok|okay|so|well|then)[\s,]+)?(?:and|what about|how about|also|same for|or)\b|^\s*(?:ok|okay)[\s,]/i;
/** Said about a run or a show, not about an appointment. */
const AT_A_RUN = /\b(?:runs?|ran|race|barrels?|jackpot|show|rodeo|class|pattern|clocked?|placed|placings?|what place)\b/i;
/** "Is the Coggins still good for Saturday": the day is a plan, not when it was done. */
const STILL_GOOD = /\b(?:still (?:good|valid|current|ok|okay)|up to date|current on|expired?|out of date|good (?:through|until|till|for))\b/i;
/** "The month before": counted back from the stretch the message before asked about. */
export const ONE_BEFORE = /\b(?:the )?(week|month|year) before(?: that)?\b(?! last)/i;
/** "ok and november?": in a follow-up a month by itself is that month. */
const BARE_MONTH = /\b(?<!(?:in|during|for|of|last|this|next|since) )(january|february|march|april|may|june|july|august|september|october|november|december)\b(?!\s*\d)/i;
/** Asks about what is ahead, so a stretch already past does not carry over to it. */
const AHEAD = /\b(?:due|next|coming up|upcoming)\b/i;
/** No card reads run times or placings, and a ride entry with minutes is not an answer to them. */
const COMPARES = /\b(?:more|less|fewer|higher|lower|compared?|up or down)\b.*\b(?:than|to|with)\b|\bmore or less\b|\bcompared?\b/i;
const RUN_TIME = /\bwhat time\b|\bwhat (?:was|were)\b[^?.]*(?<!\b(?:last|first|next|this|that|each|every|any) )\btimes?\b(?! (?:of|to))|\b(?:how fast|clocked?|placed|placings?|what place)\b/i;
const FOLLOW_POINT = /\b(?:it|its|that|he|she|they|him|her|hers|his|their|them|that one|those)\b/i;
/** Money that can't be told apart by kind in the expense list. */
const NO_EXPENSE_KIND: Topic[] = ["worm", "fecal", "vaccine", "coggins", "certificate", "medication", "therapy"];
const SPENDING = /\b(?:spend|spent|spending|handed|forked over|cost|costs|paid|pay|bills?|expenses?|blow|blew)\b|\bmoney\b.*\b(?:dropped|drop|gone|go|put|sunk)\b|\b(?:dropped|sunk)\b.*\b(?:money|dollars|bucks)\b|\bhow much (?:did|have) (?:i|we)\b|\bhow much (?:for|on)\b/i;

export const isFollowUp = (message: string) => FOLLOW_OPEN.test(message) || FOLLOW_POINT.test(message);

const matched = <T extends string>(message: string, lists: Partial<Record<T, string[]>>): T[] =>
  rank(message, (Object.keys(lists) as T[]).map((id) => ({ id, words: lists[id] ?? [] }))).map((r) => r.id as T);

function expenseKinds(message: string): ExpenseKind[] {
  const words = plainWords(message).replace(/ sho(?:d|eing|ed) /g, " shoe ").trim().split(" ");
  return [...new Set(words.filter((w) => w !== "other").map(guessKind).filter((k) => k !== "other"))];
}

/** `about`: the subjects the AI named, when the word lists found none. A day then leans the way they do. */
export function readAsk(message: string, today: string, about: readonly Subject[] = []): Asked {
  let subjects: Subject[] = matched(message, SUBJECT_WORDS);
  let topics = matched(message, TOPIC_WORDS);
  const lean = subjects.includes("calendar") || about.includes("calendar") ? "future" : "past";
  const follow = FOLLOW_OPEN.test(message) && BARE_MONTH.test(message);
  const plan = STILL_GOOD.test(message);
  const periods = plan ? [] : follow ? periodsIn(message.replace(BARE_MONTH, "in $1"), today) : periodsIn(message, today);
  const month = follow ? BARE_MONTH.exec(message)! : null;
  const days = (plan ? [] : datesIn(message, today, lean)).filter((d) => month || !periods.some((p) => d.from < p.to && p.from < d.to));
  const spans: Span[] = month ? [{ from: month.index, to: month.index + month[0].length }, ...days] : [...periods, ...days];
  const found: AskedPeriod[] = [
    ...periods.map((p) => ({ start: p.start, end: p.end, words: p.words })),
    ...days.map((d) => ({ start: d.day, end: d.day, words: "" })),
  ];
  const spending = SPENDING.test(message);
  const two = COMPARES.test(message) && spending && found.length === 2 && found.every((p) => p.words);
  if (two) found.sort((a, b) => b.start.localeCompare(a.start));
  const runTime = RUN_TIME.test(message), notStored = runTime && AT_A_RUN.test(message);
  let mixed = false;
  const unreadable = (runTime && !notStored) || (found.length > 1 && !two) || days.some((d) => !d.sure)
    || (!plan && unreadDates(message, today, lean).length > 0 || badDates(message, today, lean).length > 0);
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
  } else if (subjects.includes("money") && !subjects.includes("vitals")) moneyKind = expenseKinds(message)[0] ?? null;
  // "How much does Dusty weigh" is not about money.
  if (subjects.includes("vitals") && !spending) subjects = subjects.filter((s) => s !== "money");
  return {
    subjects: [...new Set(subjects)], topics, period: found[0] ?? null, moneyKind, spans,
    numbers: numbersIn(message, spans).filter((n) => !(n.value === 1 && n.unit === null)).map((n) => n.raw), unreadable, mixed, against: two ? found[1]! : null,
    notStored, compares: COMPARES.test(message),
  };
}

/** The week, month or year just before a stretch. */
export function oneBefore(unit: string, period: AskedPeriod): AskedPeriod {
  const end = addDays(period.start, -1), words = `the ${unit} before`;
  if (unit === "week") return { start: addDays(period.start, -WEEK_DAYS), end, words };
  return { start: unit === "year" ? `${end.slice(0, YEAR_CHARS)}-01-01` : `${end.slice(0, MONTH_CHARS)}-01`, end, words };
}
const WEEK_DAYS = 7, YEAR_CHARS = 4, MONTH_CHARS = 7;

/** A follow-up takes what it leaves out from the message before it. */
export function withBefore(now: Asked, before: Asked, opens: boolean, message = ""): Asked {
  const subjects = !now.subjects.length ? before.subjects : opens || !now.topics.length ? [...new Set([...now.subjects, ...before.subjects])] : now.subjects;
  const back = ONE_BEFORE.exec(message)?.[1]?.toLowerCase();
  const money = subjects.includes("money") && !now.subjects.includes("calendar");
  return {
    ...now,
    subjects: money ? ["money"] : subjects.filter((s) => s !== "money"),
    topics: money ? [] : now.topics.length ? now.topics : before.topics,
    period: back && before.period ? oneBefore(back, before.period) : now.period ?? (AHEAD.test(message) ? null : before.period),
    moneyKind: money ? now.moneyKind ?? (now.topics.length ? expenseKinds(now.topics.map((t) => TOPIC_WORDS[t][0]!).join(" "))[0] ?? null : before.moneyKind) : null,
    mixed: now.mixed || (!now.topics.length && !now.moneyKind && before.mixed),
    unreadable: now.unreadable || (!now.period && before.unreadable),
  };
}

export const followsOn = (message: string, asked: Asked, namedHorse: boolean) =>
  isFollowUp(message) || (!asked.subjects.length && (namedHorse || asked.period !== null));
