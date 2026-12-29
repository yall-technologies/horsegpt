// A question about the member's own records: code writes the answers, the AI only picks which question was asked.
import { pick, rank, type GuidedWords, type Say } from "./pieces/index.ts";
import { followsOn, readAsk } from "./cards/ask.ts";
import { cardsFor, namedIn, noMentionCard, WHICH } from "./cards/index.ts";
import { isOwn, toDo, type Net } from "./cards/net.ts";
import { askBack, hinted, noPlace, readAs } from "./cards/hints.ts";
import { partsFor, THEMES, type Theme } from "./cards/subjects.ts";
import { tidy } from "./cards/tidy.ts";
import { unknownWords } from "./cards/unknown.ts";
import type { Subject } from "./cards/words.ts";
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
const SHOWS = /\b(?:tell|show|give|list|find|pull|look)\b/i;

const answer = (card: Card, text = card.text): Answer => ({ text, links: [{ label: card.about, href: card.href }] });
/** An answer found past unknown words says how it was read. The search card already says what it looked for. */
const through = (card: Card) => (card.id.startsWith("search") ? answer(card) : answer(card, readAs(card.asks, card.text)));

/** `before` is the member's message before this one, or "". Without `more`, `first` is taken to hold every part.
 *  `agreed`: the subject the member said yes to when we asked. */
export async function answerOwn(say: Say, raw: string, before: string, first: MyRecords, context: GuidedContext, more?: LoadMore, agreed?: Theme): Promise<Answer> {
  let records = first;
  const message = tidy(raw, first.horses.rows);
  const limits = { most: context.most, reply: context.reply };
  const cardsOf = (net?: Net) => cardsFor(raw, records, context.today, context.tz, before, context.emergency, net);
  const cards = cardsOf();
  if (cards === null) return "not mine";
  const found = namedIn(message, records), asked = readAsk(message, context.today);
  const named = found.horses.length > 0 || found.which !== undefined || found.doubt;
  const followed = before !== "" && followsOn(message, asked, named);
  const own = named || isOwn(message), asks = ASKS.test(raw) || followed || (own && asked.subjects.length > 0 && isShort(message));
  const missing = own && (asks || SHOWS.test(message)) ? "don't have it" : "not mine";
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
  const nowhere = () => { const card = named ? noMentionCard(raw, records, context.today, context.tz) : null; return card ? answer(card) : missing; };
  const direct = told || agreed ? null : await choose(cards);
  if (direct) return answer(direct);
  if (!asks || toDo(message) || !(own || asked.subjects.length || prior)) return missing;
  // The word lists knew the subject but not every word: the same cards, read past those words.
  // Insurance has no place in the records, so no subject the AI could name would answer it.
  if (noPlace(message)) return nowhere();
  if (!cards.length && !agreed) {
    const near = await choose(cardsOf({}) ?? [], true);
    if (near) return through(near);
  }
  // Nothing can be built for a day, a number or a word that changes the question, whatever the subject.
  if (!cardsOf({ probe: true })?.length) return missing;
  const hint = hinted(message, found.spans);
  // Every unknown word has to be one the hint explains, or the hint may be about only half of the question.
  const clear = hint.themes.length > 0 && unknownWords(message, found.spans, asked, records).words.every((w) => hint.words.has(w));
  const about = agreed ?? await theme(clear ? hint.themes : THEMES);
  if (about?.net?.subjects) {
    if (more && partsFor(about.net.subjects).some((p) => records[p] === undefined)) records = await more(about.net.subjects);
    const last = await choose(cardsOf(about.net) ?? [], true);
    // The AI's word alone does not settle the subject: a true card about something else is still a wrong answer.
    if (last) return clear || agreed ? through(last) : { text: askBack(about), links: [] };
  }
  return nowhere();
}
