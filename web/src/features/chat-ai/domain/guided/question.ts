// A question about the member's own records: code writes the answers, the AI only picks which question was asked.
import { pick, rank, tokens, type GuidedWords, type Say, type Span } from "./pieces/index.ts";
import { followsOn, isFollowUp, LAST_ONE, readAsk } from "./cards/ask.ts";
import { costOfThat } from "./cards/cost.ts";
import { cardsFor, namedIn, noMentionCard, partlyRead, THEIR_OWN, WHICH } from "./cards/index.ts";
import { isOwn, toDo, type Net } from "./cards/net.ts";
import { askBack, hinted, noPlace, readAs } from "./cards/hints.ts";
import { fitting, isEmpty, partWords, together } from "./cards/part.ts";
import { sameWord } from "./cards/same-word.ts";
import { mentioned } from "./cards/search.ts";
import { partsFor, THEMES, type Theme } from "./cards/subjects.ts";
import { splitStory, withoutLead } from "./cards/story.ts";
import { THEIRS } from "./cards/theirs.ts";
import { tidy } from "./cards/tidy.ts";
import { unknownWords } from "./cards/unknown.ts";
import type { Subject } from "./cards/words.ts";
import { worried } from "./cards/worry.ts";
import type { Card, MyRecords } from "./records.ts";

export type GuidedContext = {
  today: string; tz: string;
  /** Admin's instruction texts. */
  words: GuidedWords;
  /** Settings: how many cards the AI may pick from, and the longest reply it may give. */
  most: number; reply: number;
  /** The Admin setting ai_emergency_words as phrases. */
  emergency?: readonly string[];
};
export type Answer = { text: string; links: { label: string; href: string }[] } | "not mine" | "don't have it";
/** Reads the records again with these subjects as well, once the AI has said what the message is about. */
export type LoadMore = (subjects: readonly Subject[]) => Promise<MyRecords>;

const QUESTION = "Which line asks the same thing as the message?", NONE = "None of these ask that.";
const ABOUT = "What is the message asking about, in this member's own records?", ELSE = "None of these. It is about something else, or it is not clear.";
/** Reads like a question. "Tell me" alone could be a joke or a story. */
const ASKS = /\?|\b(?:who|what|when|where|which|how)(?:'?s|'?re)?\b|^\s*(?:(?:ok|okay|so|um|uh|hey|and|now|well|alright)[\s,]+)*(?:is|are|was|were|did|do|does|has|have|had|any|total|show|list)\b/i;
/** "Tango roping minutes this month": a few words with no verb are asked, not told. */
const SHORT_WORDS = 7, TOLD = /\b(?:was|were|is|are|am|be|felt|got|had|did|went|will|feels|looks|looked|love|loves|like|likes)\b/i;
const isShort = (message: string) => message.trim().split(/\s+/).length <= SHORT_WORDS && !TOLD.test(message);
const WRITES = /\b(?:write|put|jot|log|save|note|mark|add|enter|record) (?:it|that|this|them)\b/i;
const HAPPENED = /\b(?:gave|came|done|threw|lost|took|paid|spent|bought|rode|ran|put|\p{L}{3,}ed)\b/iu;
/** Shorthand that may be a question: short, and with no verb that tells of something. */
export const shortAsk = (message: string) => isShort(message) && !HAPPENED.test(message);
/** Do their records answer it as it stands? */
export function answersIt(message: string, before: string, records: MyRecords, context: GuidedContext): boolean {
  const cards = cardsFor(message, records, context.today, context.tz, before, context.emergency);
  return Boolean(cards?.length) && !toDo(message);
}
const SHOWS = /\b(?:tell|show|give|list|find|pull|look)\b/i;

/** The message without its days and the horses' names, which may hold words like "last" of their own. */
const without = (message: string, spans: readonly Span[]) => [...spans].sort((a, b) => b.from - a.from).reduce((text, s) => `${text.slice(0, s.from)} ${text.slice(s.to)}`, message);
const answer = (card: Card, text = card.text): Answer => ({ text, links: [{ label: card.about, href: card.href }] });
/** An answer found past unknown words says how it was read. The search card already says what it looked for. */
const through = (card: Card) => (card.id.startsWith("search") ? answer(card) : answer(card, readAs(card.asks, card.text)));

/** `before` is the member's message before this one, or "". Without `more`, `first` is taken to hold every part.
 *  `agreed`: the subject the member said yes to when we asked. */
export async function answerOwn(say: Say, whole: string, chat: string, first: MyRecords, context: GuidedContext, more?: LoadMore, agreed?: Theme): Promise<Answer> {
  let records = first;
  const { ask, story } = splitStory(whole), raw = withoutLead(ask, context.today, namedIn(ask, first).spans);
  if (story && (worried(story, context.emergency ?? []) || THEIRS.test(story) || THEIR_OWN.test(story))) return "not mine";
  // The question leans on the story when it says "it" or "that one"; otherwise it stands by itself.
  const before = story && isFollowUp(raw) && (namedIn(story, first).horses.length > 0 || readAsk(story, context.today).subjects.length > 0) ? story : chat;
  const message = tidy(raw, first.horses.rows);
  const limits = { most: context.most, reply: context.reply };
  const found = namedIn(message, records), asked = readAsk(message, context.today);
  const earlier = tidy(before, first.horses.rows), earlierAsk = readAsk(earlier, context.today), earlierFound = namedIn(earlier, first);
  const follows = before !== "" && followsOn(message, asked, found.horses.length > 0 || found.which !== undefined || found.doubt);
  const part = { compares: asked.compares, future: (asked.period?.start ?? "") > context.today,
    said: partWords(without(message, [...asked.spans, ...found.spans]), follows ? without(earlier, [...earlierAsk.spans, ...earlierFound.spans]) : "") };
  const cardsOf = (net?: Net) => {
    const all = cardsFor(raw, records, context.today, context.tz, before, context.emergency, net);
    return all && (all[0]?.id === WHICH ? all : fitting(all, { ...part, guessed: net?.subjects !== undefined }));
  };
  const cards = cardsOf();
  if (cards === null) return "not mine";
  const named = found.horses.length > 0 || found.which !== undefined || found.doubt;
  const followed = before !== "" && followsOn(message, asked, named);
  const own = named || isOwn(message), asks = ASKS.test(raw) || followed || (own && asked.subjects.length > 0 && isShort(message));
  // "How much did it cost?" after a question about their own horse is about their records too.
  const theirCost = before !== "" && costOfThat(message, records) && (earlierFound.horses.length > 0 || isOwn(earlier));
  const missing = (own || theirCost) && (asks || SHOWS.test(message)) ? "don't have it" : "not mine";
  if (cards[0]?.id === WHICH) return answer(cards[0]);
  if (records.horses.failed) return missing === "not mine" ? missing : answer(cards[0]!);
  // "I love my horses" is no question about the list of them.
  if (!asks && !SHOWS.test(message) && asked.subjects.length && asked.subjects.every((s) => s === "horses")) return "not mine";
  const prior = followed ? before : "";
  const said = prior ? `${prior}\n${message}` : message;

  const choose = async (from: readonly Card[], net = false): Promise<Card | null> => {
    if (!from.length) return null;
    // The words of the message before only help to sort when this one is short of them.
    const ranked = [...rank(message, from), ...rank(prior, from)].map((r) => r.id);
    // Words found in their records are the most telling thing about the message, so that card is always offered.
    const search = from.filter((c) => c.id === "search").map((c) => c.id), rest = [...ranked, ...from.map((c) => c.id)].filter((id) => !search.includes(id));
    // Read past words we do not know, the cards about the subject come first and the search last.
    const others = [...new Set(rest)].slice(0, context.most - search.length), top = (net ? [...others, ...search] : [...search, ...others]).map((id) => from.find((c) => c.id === id)!);
    const picked = await pick(say, { message: said, question: QUESTION, choices: top.map((c) => ({ id: c.id, text: c.asks })), none: NONE }, context.words, limits);
    return typeof picked === "string" ? null : top.find((c) => c.id === picked.id)!;
  };
  /** One subject from the list, then the part of it. A list longer than the setting is asked in pieces. */
  const theme = async (list: readonly Theme[]): Promise<Theme | null> => {
    for (let at = 0; at < list.length; at += context.most) {
      const some = list.slice(at, at + context.most);
      const picked = await pick(say, { message: said, question: ABOUT, choices: some.map(({ id, text }) => ({ id, text })), none: ELSE }, context.words, limits);
      if (typeof picked === "string") continue;
      const one = some.find((t) => t.id === picked.id)!;
      return one.parts ? theme(one.parts) : one;
    }
    return null;
  };

  // "We sold the trailer" tells something: a list of records that say "trailer" is no answer to it.
  const told = !asks && !SHOWS.test(message) && cards.every((c) => c.id === "search");
  const hint = hinted(message, found.spans);
  // Pills have a place in the records, so not finding the word "pills" says nothing. Insurance has none, and is looked for by every word for it.
  const nowhere = () => { const card = named ? noMentionCard(raw, records, context.today, context.tz, (w) => noPlace(w) && !mentioned(records, "insurance")) : null; return card ? answer(card) : missing; };
  const direct = told || agreed ? null : await choose(cards);
  if (direct) return answer(direct);
  if (!asks || toDo(message) || !(own || asked.subjects.length || prior)) return missing;
  // The word lists knew the subject but not every word: the same cards, read past those words.
  // Insurance has no place in the records, so no subject the AI could name would answer it.
  if (noPlace(message)) return nowhere();
  const strange = [...unknownWords(message, found.spans, asked, records).words, ...(follows ? unknownWords(earlier, earlierFound.spans, earlierAsk, records).words : [])];
  /** Every word we do not know has to stand in the answer itself, or the answer may be about something else. */
  const explained = (card: Card) => strange.every((w) => hint.words.has(w) || tokens(`${card.asks} ${card.text}`).some((t) => sameWord(t.w, w)));
  if (!cards.length && !agreed && !hint.themes.length) {
    const near = await choose((cardsOf({}) ?? []).filter(explained), true);
    if (near) return through(near);
  }
  // "Write that down on Juno" asks for something else than what is on record.
  const quoted = agreed || WRITES.test(message) || (follows && LAST_ONE.test(message)) ? null : await choose(partlyRead(raw, records, context.today, context.tz), true);
  if (quoted) return answer(quoted);
  // Nothing can be built for a day, a number or a word that changes the question, whatever the subject.
  if (!cardsOf({ probe: true })?.length) return missing;
  // Every unknown word has to be one the hint explains, or the hint may be about only half of the question.
  const clear = hint.themes.length > 0 && strange.every((w) => hint.words.has(w));
  if (clear && !agreed) {
    const wanted = hint.themes.flatMap((t) => t.net?.subjects ?? []);
    if (more && partsFor(wanted).some((p) => records[p] === undefined)) records = await more(wanted);
    // "What's Boots on" is medicine or feed. Code looks in both, so there is nothing for the AI to guess.
    const sides = hint.themes.map((t) => (t.net ? cardsOf(t.net) ?? [] : [])), all = sides.flat(), full = all.filter((c) => !isEmpty(c));
    const one = sides.every((s) => s.length === 1) ? await choose([together(full.length ? full : all)], true) : null;
    return one ? through(one) : nowhere();
  }
  const about = agreed ?? await theme(THEMES);
  if (about?.net?.subjects) {
    if (more && partsFor(about.net.subjects).some((p) => records[p] === undefined)) records = await more(about.net.subjects);
    const last = await choose(cardsOf(about.net) ?? [], true);
    // The AI's word alone does not settle the subject: a true card about something else is still a wrong answer.
    // A yes settles the subject, not the words that were not read: a "none" is no answer then, and the rest says what it left out.
    const unread = last ? strange.filter((w) => !tokens(`${last.asks} ${last.text}`).some((t) => sameWord(t.w, w))) : [];
    if (last && agreed && unread.length && isEmpty(last)) return missing;
    if (last) return agreed ? answer(last, `${readAs(last.asks, last.text)}${unread.length ? ` I did not follow ${unread.map((w) => `"${w}"`).join(" or ")}, so that is not in this.` : ""}`) : { text: askBack(about), links: [] };
  }
  return nowhere();
}
