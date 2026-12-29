// Puts what the member asked for on cards that wait for their tap.
import "server-only";
import { assumedDay, detailsOf, pinDay } from "../../domain/guided/actions/details";
import type { Proposal } from "../../domain/guided/actions";
import type { Made } from "../../domain/guided/chat-lines";
import { cardHref } from "../card-href";
import { propose } from "../propose";

const NOT_MADE = "The confirm card could not be made, and nothing was saved. Try again.";
export type Card = { label: string; href: string };

/** In order, stopping at the first that gets no card. Every one waits, whatever kind of action it is. */
export async function proposeAll(list: readonly Proposal[], conversationId: string | null, today: string): Promise<{ made: Made[]; cards: Card[] }> {
  const made: Made[] = [], cards: Card[] = [];
  for (const { key, args } of list) {
    const got = await propose(key, pinDay(key, args, today), conversationId, { always: true }).catch((e: unknown) => {
      console.error("[guided] propose:", e instanceof Error ? e.message : e);
      return { state: "failed" as const, message: NOT_MADE };
    });
    if (got.state === "waiting") {
      made.push({ waits: true, summary: got.summary, details: detailsOf(got.args, assumedDay(key, args)) });
      cards.push({ label: got.summary, href: cardHref(got.id) });
      continue;
    }
    made.push({ waits: false, why: got.state === "done" ? got.summary : got.message });
    break;
  }
  return { made, cards };
}
