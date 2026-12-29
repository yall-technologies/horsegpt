// The words around a guided reply in the chat. All written here, none by an AI.
import { FOLLOW_UPS } from "../../../../core/ai/written-answer.ts";
import { splitFollowUps } from "../answer-format.ts";
import type { Turn } from "./actions/types.ts";
import { NO, YES } from "./actions/replies.ts";

/** What came of one thing the member asked for: a card that waits, or why there is none. */
export type Made = { waits: true; summary: string; details: readonly string[] } | { waits: false; why: string };

const ONE = "Nothing is saved yet. Check this, then tap Confirm on the card.";
const MANY = "Nothing is saved yet. Check these, then tap Confirm on each card you want.";
const STOPPED = "I stopped there. Ask again for anything that has no card.";
// The member may have tapped the card since, so neither line says what is saved now.
const TAP = "I can't tap Confirm for you. If the card still says \"Waiting for you\", tap Confirm on it to save it.";
const LEAVE = "Okay. If the card still says \"Waiting for you\", tap Cancel on it. If it says \"Done\", tap Undo.";

/** The reply that goes with the cards. `asked`: how many things the message asked for. */
export function madeText(made: readonly Made[], asked = made.length): string {
  const cards = made.filter((m) => m.waits), refused = made.filter((m) => !m.waits);
  const parts = cards.map((c) => [`**${c.summary}**`, ...c.details.map((line) => `- ${line.replace(/\s+/g, " ")}`)].join("\n"));
  const opening = cards.length ? [cards.length > 1 ? MANY : ONE] : [];
  return [...opening, ...parts, ...refused.map((r) => r.why), ...(asked > 1 && (refused.length || made.length < asked) ? [STOPPED] : [])].join("\n\n");
}

/** A typed yes or no to a card. Only a tap counts, so it says where to tap. Null when the message is something else. */
export function tapReply(message: string, lastSaid: string | undefined): string | null {
  if (!lastSaid || !(lastSaid.startsWith(ONE) || lastSaid.startsWith(MANY) || lastSaid === TAP || lastSaid === LEAVE)) return null;
  if (YES.test(message)) return TAP;
  return NO.test(message) ? LEAVE : null;
}

/** A question with its replies as buttons, the way the chat already shows suggested questions. */
export const withTaps = (text: string, taps: readonly string[] = []) => (taps.length ? `${text}\n${FOLLOW_UPS} ${taps.join(" | ")}` : text);
/** The talk before without the buttons, so a reply is matched against the question alone. */
export const withoutTaps = (before: readonly Turn[]): Turn[] => before.map((turn) => (turn.role === "assistant" ? { ...turn, content: splitFollowUps(turn.content).body } : turn));
