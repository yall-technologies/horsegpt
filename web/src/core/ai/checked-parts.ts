import type { ModelMessage, TextStreamPart, ToolSet } from "ai";
import type { AnswerEvent } from "./answer-event.ts";
import { checkedAgain, type Round } from "./checked-again.ts";
import { unsupported } from "./unsupported.ts";
import { onlyPromises } from "./written-answer.ts";
import { writtenParts, type Written } from "./written-parts.ts";

type Pass = { fullStream: AsyncIterable<TextStreamPart<ToolSet>>; responseMessages: PromiseLike<ModelMessage[]> };
type Checks = {
  asked: ModelMessage[]; given: string; lookups: readonly string[]; beside: readonly string[];
  start: (round: Round) => Pass; writeNow: (replies: ModelMessage[]) => Pass;
  /** Does the answer cite a real source it was given? Left out when it may come from anywhere, such as HorseGPT's own help. */
  sourced?: (text: string) => boolean;
  stopped: () => boolean; hasTime: () => boolean;
};
const MOST_ROUNDS = 3; // the answer, one that looks things up when it never did, one written without what it made up
export const NOT_MATCHED = "\n\nSome names or numbers here could not be matched to a source. Check them before you rely on them.";

/** Writes the answer, compares its names and numbers with what the AI was given, and has it put right before it is done. */
export async function* checkedParts(so: Written, c: Checks): AsyncGenerator<AnswerEvent> {
  const replies: ModelMessage[] = [];
  let round: Round = { messages: c.asked, tools: true };
  for (let n = 1; ; n++) {
    const before = so.text;
    const pass = c.start(round);
    try {
      yield* writtenParts(so, pass, async () => c.writeNow([...replies, ...await pass.responseMessages]), c.stopped, c.lookups, c.beside);
    } catch (e) {
      if (c.stopped() || n === 1) throw e;
      so.cut = true;
    }
    if (n > 1 && so.cut) { // putting it right took too long: the answer it already had stands, and says what it is
      so.cut = false; so.text = before; so.trace.push("check:kept-first");
      yield { type: "step" };
      yield { type: "text", text: before + NOT_MATCHED };
      return;
    }
    const missing = so.cut ? [] : unsupported(so.text, [c.given, ...so.given].join("\n"));
    // An answer from memory alone names no source, or makes a source number up. It has to be looked up, even when it holds no name or number to compare.
    const promised = !so.cut && !so.button && onlyPromises(so.text);
    const unread = promised || n === 1 && !!c.sourced && !so.cut && !so.looked && !so.button && !c.sourced(so.text);
    so.trace.push(`check:${unread ? "unread" : missing.length}`);
    if (!missing.length && !unread) return;
    if (n === MOST_ROUNDS || !c.hasTime()) { yield { type: "text", text: NOT_MATCHED }; return; }
    replies.push(...await pass.responseMessages);
    round = checkedAgain(c.asked, replies, missing, so.looked && !promised);
    replies.push(...round.messages.slice(c.asked.length + replies.length));
    yield { type: "tool", name: "check_answer" };
  }
}
