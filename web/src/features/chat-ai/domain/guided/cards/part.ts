// Which part of a subject is asked: the last one, the next one, how many, the total, what is behind.
// Code settles it, so whichever line the AI picks is about the thing asked. A part no card answers leaves no card.
import type { Card } from "../records.ts";
import type { Subject, Topic } from "./words.ts";
import { TOPIC_WORDS } from "./words.ts";

const BEHIND = /\b(?:overdue|past due|past (?:its|their|the) (?:due )?date|behind|late|missed|miss|slipp?(?:ed|ing)|slack\w*|expired|lapsed|out of date|up to date|current|valid|still (?:good|ok|okay)|good (?:for|through|until|till)|good|ran out)\b/i;
const NEXT = /\b(?:next|due|upcoming|coming|schedul\w*|booked|supposed to|needs?|expires?|runs? out|lined up|(?:is|are|'s) .*\bup)\b/i;
const LAST = /\b(?:last|latest|newest|most recent|when)\b/i;
/** Weight that went up or down, not the reading itself. */
const CHANGE = /\b(?:gain\w*|los(?:e|es|ing|s|t)|drop\w*|put on|chang\w*|up or down|than|since|increas\w*|decreas\w*|differ\w*|compar\w*|more|less|before)\b/i;
const EACH = /\b(?:each|per|by|every|which) (?:horse|one)\b|\bwhich (?:of my )?horses?\b/i;
const ON_WHAT = /\b(?:on what|what (?:did|have|do) (?:i|we) (?:spend|spent|blow|pay|paid) (?:it |(?:my |our |the )?money )?(?:the (?:most|least) )?(?:for|on)|categor\w*|breakdown|broken down|where (?:did|does|is|has) .*\b(?:go|going|gone|went))\b/i;
const MET = /\b(?:met|done|reach\w*|finish\w*|hit|knock\w*|accomplish\w*|made|complete\w*|achiev\w*|realis\w*|realiz\w*)\b/i;
const OPEN = /\b(?:open|still|left|remaining|working|to go|where (?:we|am i|are we|i'm) at|unfinished|due)\b/i;
const RAN = /\b(?:runs?|ran|used|uses?|times)\b/i, EVERY_HEAD = /\b(?:each|every|apiece|most|least|fewest)\b/i;
const ALL_OF_IT = /\b(?:details|tell me about|info|information|everything)\b/i;

const TOPICS = Object.keys(TOPIC_WORDS) as Topic[];
const SUBJECTS: Subject[] = ["details", "calendar", "money", "vitals", "rides", "goals", "stock", "horses"];
const topicOf = (card: Card) => TOPICS.find((t) => card.id.startsWith(`${t}-`));
/** The subject a card is about. A search card has none: it only quotes. */
const subjectOf = (card: Card): Subject | "search" | null => {
  if (card.id.startsWith("search")) return "search";
  return topicOf(card) ? "care" : SUBJECTS.find((s) => card.id.startsWith(`${s}-`)) ?? null;
};
const partOf = (card: Card) => card.id.split("-")[1] ?? "";

/** `said`: the message without its days and horse names. `future`: the stretch asked about has not begun. */
export type PartAsk = { said: string; future: boolean; compares: boolean; /** The subject came from a hint, so a side with nothing on it is left out. */ guessed?: boolean };

/** An answer that only says there is nothing. */
export const isEmpty = (card: Card) => /^(?:No |There is no |There are not )/.test(card.text);

const SAYS = [BEHIND, NEXT, LAST, CHANGE, EACH, ON_WHAT, MET, OPEN, /\b(?:how many|how often|how long|how much|total)\b/i];
/** "And Tango?" names no part, so it asks for the part the message before did. */
export const partWords = (message: string, before: string) => (before && !SAYS.some((re) => re.test(message)) ? `${before} ${message}` : message);

const first = (cards: readonly Card[], parts: readonly string[]) => parts.map((p) => cards.find((c) => partOf(c) === p)).find((c) => c !== undefined);
const only = (card: Card | undefined) => (card ? [card] : []);

/** Several true answers to one question that asked for several things. */
export function together(cards: readonly Card[]): Card {
  const [one] = cards;
  return cards.length === 1 ? one! : { ...one!, words: cards.flatMap((c) => c.words), asks: cards.map((c) => c.asks).join(" And: "), text: cards.map((c) => c.text).join(" ") };
}

const WIDE: Partial<Record<Topic, Topic[]>> = { farrier: ["shoes", "trim"], dental: ["float"] };
const MOST_TOPICS = 3;

function care(cards: readonly Card[], ask: PartAsk): Card[] {
  const cost = first(cards, ["cost"]);
  if (cost) return [cost];
  const { said } = ask, by = [...new Set(cards.map((c) => topicOf(c)!))];
  // "Teeth floated" is the floating, not every dental visit.
  const topics = by.filter((t) => !WIDE[t]?.some((n) => by.includes(n)));
  const counted = /\b(?:how many|how often|history|all the dates|every time|number of)\b/i.test(said);
  const wanted = counted ? ["count"] : BEHIND.test(said) ? ["current", "due"] : NEXT.test(said) || ask.future ? ["due"] : ["what", "last"];
  const each = topics.map((t) => first(cards.filter((c) => topicOf(c) === t), wanted));
  // One of the things asked with no answer: the rest alone would pass for the whole.
  if (!each.length || each.length > MOST_TOPICS || !each.every((c) => c !== undefined)) return [];
  const full = ask.guessed ? each.filter((c) => !isEmpty(c)) : each;
  return [together(full.length ? full : each)];
}

function calendar(cards: readonly Card[], { said }: PartAsk): Card[] {
  const period = cards.find((c) => partOf(c) === "period");
  if (period) return [period];
  const late = BEHIND.test(said) && !/\bdue\b/i.test(said.replace(/\bpast due\b/gi, " ")), ahead = /\b(?:next|upcoming|coming|soon)\b/i.test(said);
  return late && ahead ? [together(cards)] : only(first(cards, [late ? "overdue" : "next"]));
}

function money(cards: readonly Card[], { said }: PartAsk): Card[] {
  const compared = cards.find((c) => c.id === "money-compare");
  if (compared) return [compared];
  const part = EACH.test(said) ? "horses" : ON_WHAT.test(said) ? "kinds" : LAST.test(said) ? "last" : "total";
  // With no days said, all of it: the card says so. This month or this year was not asked.
  const all = cards.filter((c) => /-(?:all|period)$/.test(c.id));
  // "What did I blow on entry fees" names the kind already, so the total is what is asked.
  return only(first(all, part === "kinds" ? ["kinds", "total"] : [part]));
}

function rides(cards: readonly Card[], { said }: PartAsk): Card[] {
  if (cards.some((c) => c.id === "rides-not-stored")) return [...cards];
  if (NEXT.test(said)) return [];
  return only(first(cards, [LAST.test(said) && !/\b(?:how many|how often|total|altogether)\b/i.test(said) ? "last" : "count"]));
}

function goals(cards: readonly Card[], { said }: PartAsk): Card[] {
  const met = MET.test(said), open = OPEN.test(said);
  if (met && open) return /\bstill\b|\bopen\b|\bleft\b|\bremaining\b/i.test(said) ? only(first(cards, ["open"])) : [];
  return only(first(cards, [met ? "met" : "open"]));
}

function stock(cards: readonly Card[], { said, compares }: PartAsk): Card[] {
  const tagged = cards.filter((c) => c.id.startsWith("stock-use-"));
  if (tagged.length) return tagged.length <= MOST_TOPICS ? [together(tagged)] : [];
  if (cards.some((c) => c.id === "stock-unused" || c.id === "stock-most")) return cards.slice(0, 1);
  if (compares) return only(first(cards, ["compare"]));
  const days = first(cards, ["days"]);
  // "How many times has each been run" is not how many there are.
  return days ? [days] : only(RAN.test(said) || EVERY_HEAD.test(said) ? undefined : first(cards, ["count"]));
}

function details(cards: readonly Card[], { said }: PartAsk): Card[] {
  const asked = first(cards, ["asked"]), all = first(cards, ["all"]);
  return asked ? [asked] : all ? (ALL_OF_IT.test(said) ? [all] : []) : cards.slice(0, 1);
}

const BY: Partial<Record<Subject, (cards: readonly Card[], ask: PartAsk) => Card[]>> = {
  care, calendar, money, rides, goals, stock, details,
  vitals: (cards, { said }) => only(first(cards, [CHANGE.test(said) ? "change" : "latest"])),
  horses: (cards) => cards.slice(0, 1),
};

/** Several subjects at once: which one the message is about, or null when it could be either. */
function settle(subjects: readonly Subject[], said: string): Subject | null {
  if (subjects.length === 1) return subjects[0]!;
  if (subjects.includes("goals")) return "goals";
  const rest = subjects.filter((s) => s !== "calendar");
  // "Next ride" is on the calendar. "Rides today" are in the log.
  if (rest.length === 1) return NEXT.test(said) || BEHIND.test(said) ? "calendar" : rest[0]!;
  return null;
}

/** Only the cards about what was asked. */
export function fitting(cards: readonly Card[], ask: PartAsk): Card[] {
  if (cards.length === 1 && cards[0]!.id === "probe") return [...cards];
  const kinds = cards.map((c) => ({ c, s: subjectOf(c) })), quotes = kinds.filter((k) => k.s === "search").map((k) => k.c);
  if (kinds.some((k) => k.s === null)) return [...cards];
  const subjects = [...new Set(kinds.flatMap((k) => (k.s === "search" ? [] : [k.s as Subject])))];
  if (!subjects.length) return quotes;
  const of = (subject: Subject) => BY[subject]!(kinds.filter((k) => k.s === subject).map((k) => k.c), ask);
  const subject = settle(subjects, ask.said), found = subject ? of(subject) : [];
  // Records that hold a word say nothing about when the next one is due.
  return found.length ? found : (NEXT.test(ask.said) || BEHIND.test(ask.said)) && subjects.length ? [] : quotes;
}
