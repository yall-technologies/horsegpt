// A question about the member's own records: code writes the answers, the AI only picks which question was asked.
import { pick, rank, type GuidedWords, type Say } from "../../../../core/ai/guided/index.ts";
import { followsOn, readAsk } from "./cards/ask.ts";
import { cardsFor, namedIn, WHICH } from "./cards/index.ts";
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

const QUESTION = "Which line asks the same thing as the message?";
const NONE = "None of these ask that.";
const OWN = /\b(?:my|mine|i|we|our|i've|we've|i'm)\b/i;

const answer = (card: Card): Answer => ({ text: card.text, links: [{ label: card.about, href: card.href }] });

/** `before` is the member's message before this one, or "". */
export async function answerOwn(say: Say, message: string, before: string, records: MyRecords, context: GuidedContext): Promise<Answer> {
  const cards = cardsFor(message, records, context.today, context.tz, before, context.emergency);
  if (cards === null) return "not mine";
  const found = namedIn(message, records);
  const named = found.horses.length > 0 || found.which !== undefined || found.doubt;
  const missing = named || OWN.test(message) ? "don't have it" : "not mine";
  if (!cards.length) return missing;
  if (cards[0]!.id === WHICH) return answer(cards[0]!);
  if (records.horses.failed) return missing === "not mine" ? missing : answer(cards[0]!);
  const prior = before && followsOn(message, readAsk(message, context.today), named) ? before : "";
  // The words of the message before only help to sort when this one is short of them.
  const ranked = [...rank(message, cards), ...rank(prior, cards)].map((r) => r.id);
  // Words found in their records are the most telling thing about the message, so that card is always offered.
  const order = [...new Set([...cards.filter((c) => c.id === "search").map((c) => c.id), ...ranked, ...cards.map((c) => c.id)])];
  const top = order.slice(0, context.most).map((id) => cards.find((c) => c.id === id)!);
  const choices = top.map((c) => ({ id: c.id, text: c.asks }));
  const said = prior ? `${prior}\n${message}` : message;
  const picked = await pick(say, { message: said, question: QUESTION, choices, none: NONE }, context.words, { most: context.most, reply: context.reply });
  if (picked === "none" || picked === "unsure") return missing;
  return answer(top.find((c) => c.id === picked.id)!);
}
