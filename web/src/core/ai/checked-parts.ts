import type { ModelMessage, TextStreamPart, ToolSet } from "ai";
import type { AnswerEvent } from "./answer-event.ts";
import { lookItUp, readAgain, type Round } from "./checked-again.ts";
import { reviewReply } from "./review-reply.ts";
import { unsupported } from "./unsupported.ts";
import { onlyPromises } from "./written-answer.ts";
import { nothingYet, writtenParts, type Written } from "./written-parts.ts";

type Pass = { fullStream: AsyncIterable<TextStreamPart<ToolSet>>; responseMessages: PromiseLike<ModelMessage[]> };
type Checks = {
  asked: ModelMessage[]; given: string; lookups: readonly string[]; beside: readonly string[];
  start: (round: Round) => Pass; writeNow: (talk: ModelMessage[]) => Pass;
  /** Does the answer cite a real source it was given? Left out when it may come from anywhere, such as HorseGPT's own help. */
  sourced?: (text: string) => boolean;
  /** Looks the question up without the AI, and gives back what came, or "". */
  lookUp?: () => Promise<string>;
  stopped: () => boolean; hasTime: () => boolean;
};
export const NOT_MATCHED = "\n\nSome names or numbers here could not be matched to a source. Check them before you rely on them.";
export const NOT_CHECKED = "\n\nI couldn't match this answer to a source, so treat it as general knowledge and check it before you rely on it.";
const CHECKING: AnswerEvent = { type: "tool", name: "check_answer" };

/** Writes the answer, then reads it against what the lookups gave back. The member reads the first one meanwhile. */
export async function* checkedParts(so: Written, c: Checks): AsyncGenerator<AnswerEvent> {
  const talk = [...c.asked];
  const again = (pass: Pass) => async () => c.writeNow([...talk, ...await pass.responseMessages]);
  const uncited = () => !so.button && !!c.sourced && !c.sourced(so.text);

  let pass = c.start({ messages: talk, tools: true });
  yield* writtenParts(so, pass, again(pass), c.stopped, c.lookups, c.beside);
  if (so.cut) return;

  const memory = !so.button && (onlyPromises(so.text) || (!so.looked && uncited()));
  if (memory) {
    so.trace.push("check:unread");
    if (!c.hasTime()) { yield { type: "text", text: NOT_CHECKED }; return; }
    const before = so.text;
    talk.push(...await pass.responseMessages);
    yield { type: "tool", name: "web_search" };
    const found = await c.lookUp?.().catch(() => "") ?? "";
    yield { type: "tool-done", name: "web_search" };
    so.trace.push(found ? "looked-up:found" : "looked-up:nothing");
    if (found) { so.given.push(found); so.looked = true; }
    const round = lookItUp(talk, found);
    talk.push(...round.messages.slice(talk.length));
    pass = c.start(round);
    try {
      yield* writtenParts(so, pass, again(pass), c.stopped, c.lookups, c.beside);
    } catch (e) {
      if (c.stopped()) throw e;
      so.cut = true;
    }
    if (so.cut) { // looking it up took too long: the answer it already had stands, and says what it is
      so.cut = false; so.text = before; so.trace.push("check:kept-first");
      yield { type: "step" };
      yield { type: "text", text: before + NOT_CHECKED };
      return;
    }
  }

  const given = [c.given, ...so.given].join("\n");
  const missing = unsupported(so.text, given);
  so.trace.push(`check:${missing.length}`);
  const doubt = (unmatched: boolean): AnswerEvent[] => memory && uncited() ? [{ type: "text", text: NOT_CHECKED }] : unmatched ? [{ type: "text", text: NOT_MATCHED }] : [];
  if ((!missing.length && !so.looked) || !c.hasTime()) { yield* doubt(missing.length > 0); return; }

  yield CHECKING;
  const second = nothingYet();
  talk.push(...await pass.responseMessages);
  const last = c.start(readAgain(talk, missing));
  try {
    for await (const ev of writtenParts(second, last, () => Promise.reject(new Error("nothing written")), c.stopped, c.lookups, c.beside)) void ev;
  } catch (e) {
    if (c.stopped()) throw e;
    second.cut = true;
  }
  if (second.cut) { so.trace.push("review:cut"); yield* doubt(missing.length > 0); return; }
  const { better, quoted, notFound } = reviewReply(second.text, so.text);
  so.trace.push(better ? "review:rewritten" : "review:ok", `quoted:${quoted}`, `not-found:${notFound}`);
  if (!better) { yield* doubt(notFound > 0); return; }
  so.text = better; so.outLen += better.length;
  yield { type: "step" };
  yield { type: "text", text: better };
  // What the software named and the AI kept, it kept because a source says it in other words.
  yield* doubt(unsupported(better, given).some((item) => !missing.includes(item)));
}
