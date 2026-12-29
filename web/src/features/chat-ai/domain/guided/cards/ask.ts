// What one message asks about, read by code: subjects, kinds of care, the stretch of days, and what can't be read.
import { badDates, datesIn, numbersIn, periodsIn, rank, unreadDates, type Span } from "../../../../../core/ai/guided/index.ts";
import { guessKind, type ExpenseKind } from "../../../../../../lib/expense-csv.ts";
import { plainWords } from "../../../../../core/ai/plain-words.ts";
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
};

export const FOLLOW_OPEN = /^\s*(?:(?:ok|okay|so|well|then)[\s,]+)?(?:and|what about|how about|also|same for|or)\b|^\s*(?:ok|okay)[\s,]/i;
/** "ok and november?": in a follow-up a month by itself is that month. */
const BARE_MONTH = /\b(?<!(?:in|during|for|of|last|this|next|since) )(january|february|march|april|may|june|july|august|september|october|november|december)\b(?!\s*\d)/i;
/** Asks about what is ahead, so a stretch already past does not carry over to it. */
const AHEAD = /\b(?:due|next|coming up|upcoming)\b/i;
/** No card reads run times or placings, and a ride entry with minutes is not an answer to them. */
const NOT_STORED = /\bwhat time\b|\bwhat (?:was|were)\b[^?.]*\btimes?\b(?! (?:of|to))/i;
const FOLLOW_POINT = /\b(?:it|its|that|he|she|they|him|her|hers|his|their|them|that one|those)\b/i;
/** Money that can't be told apart by kind in the expense list. */
const NO_EXPENSE_KIND: Topic[] = ["worm", "fecal", "vaccine", "coggins", "certificate", "medication", "therapy"];
const SPENDING = /\b(?:spend|spent|spending|cost|costs|paid|pay|bills?|expenses?|blow|blew)\b|\bhow much (?:did|have) (?:i|we)\b|\bhow much (?:for|on)\b/i;

export const isFollowUp = (message: string) => FOLLOW_OPEN.test(message) || FOLLOW_POINT.test(message);

const matched = <T extends string>(message: string, lists: Partial<Record<T, string[]>>): T[] =>
  rank(message, (Object.keys(lists) as T[]).map((id) => ({ id, words: lists[id] ?? [] }))).map((r) => r.id as T);

function expenseKinds(message: string): ExpenseKind[] {
  const words = plainWords(message).replace(/ sho(?:d|eing|ed) /g, " shoe ").trim().split(" ");
  return [...new Set(words.filter((w) => w !== "other").map(guessKind).filter((k) => k !== "other"))];
}

export function readAsk(message: string, today: string): Asked {
  let subjects: Subject[] = matched(message, SUBJECT_WORDS);
  let topics = matched(message, TOPIC_WORDS);
  const lean = subjects.includes("calendar") ? "future" : "past";
  const follow = FOLLOW_OPEN.test(message) && BARE_MONTH.test(message);
  const periods = follow ? periodsIn(message.replace(BARE_MONTH, "in $1"), today) : periodsIn(message, today);
  const month = follow ? BARE_MONTH.exec(message)! : null;
  const days = datesIn(message, today, lean).filter((d) => month || !periods.some((p) => d.from < p.to && p.from < d.to));
  const spans: Span[] = month ? [{ from: month.index, to: month.index + month[0].length }, ...days] : [...periods, ...days];
  const found: AskedPeriod[] = [
    ...periods.map((p) => ({ start: p.start, end: p.end, words: p.words })),
    ...days.map((d) => ({ start: d.day, end: d.day, words: "" })),
  ];
  let unreadable = NOT_STORED.test(message) || found.length > 1 || days.some((d) => !d.sure)
    || unreadDates(message, today, lean).length > 0 || badDates(message, today, lean).length > 0;
  const spending = SPENDING.test(message);
  let moneyKind: ExpenseKind | null = null;
  if (/#\s*\w/.test(message)) subjects = [...subjects, "stock"];
  if (topics.length) subjects = [...subjects, "care"];
  if (spending) {
    const kinds = expenseKinds(message);
    moneyKind = kinds[0] ?? null;
    // Hay and grain are both kinds of feed; a Coggins cost can be found by the words on the expense.
    unreadable ||= kinds.length > 1 || (!kinds.length && topics.some((t) => NO_EXPENSE_KIND.includes(t) && t !== "coggins"));
    subjects = ["money"];
    topics = [];
  } else if (subjects.includes("money") && !subjects.includes("vitals")) moneyKind = expenseKinds(message)[0] ?? null;
  // "How much does Dusty weigh" is not about money.
  if (subjects.includes("vitals") && !spending) subjects = subjects.filter((s) => s !== "money");
  return {
    subjects: [...new Set(subjects)], topics, period: found[0] ?? null, moneyKind, spans,
    numbers: numbersIn(message, spans).filter((n) => !(n.value === 1 && n.unit === null)).map((n) => n.raw), unreadable,
  };
}

/** A follow-up takes what it leaves out from the message before it. */
export function withBefore(now: Asked, before: Asked, opens: boolean, message = ""): Asked {
  const subjects = !now.subjects.length ? before.subjects : opens || !now.topics.length ? [...new Set([...now.subjects, ...before.subjects])] : now.subjects;
  const money = subjects.includes("money") && !now.subjects.includes("calendar");
  return {
    ...now,
    subjects: money ? ["money"] : subjects.filter((s) => s !== "money"),
    topics: money ? [] : now.topics.length ? now.topics : before.topics,
    period: now.period ?? (AHEAD.test(message) ? null : before.period),
    moneyKind: money ? now.moneyKind ?? (now.topics.length ? expenseKinds(now.topics.map((t) => TOPIC_WORDS[t][0]!).join(" "))[0] ?? null : before.moneyKind) : null,
    unreadable: now.unreadable || (!now.period && before.unreadable),
  };
}

export const followsOn = (message: string, asked: Asked, namedHorse: boolean) =>
  isFollowUp(message) || (!asked.subjects.length && (namedHorse || asked.period !== null));
