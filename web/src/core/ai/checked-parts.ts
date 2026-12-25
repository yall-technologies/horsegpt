import type { ModelMessage, TextStreamPart, ToolSet } from "ai";
import type { AnswerEvent } from "./answer-event.ts";
import { lookItUp, readAgain, type Round } from "./checked-again.ts";
import { unsupported } from "./unsupported.ts";
import { onlyPromises } from "./written-answer.ts";
import { nothingYet, writtenParts, type Written } from "./written-parts.ts";

type Pass = { fullStream: AsyncIterable<TextStreamPart<ToolSet>>; responseMessages: PromiseLike<ModelMessage[]> };
type Checks = {
  asked: ModelMessage[]; given: string; lookups: readonly string[]; beside: readonly string[];
  start: (round: Round) => Pass; writeNow: (talk: ModelMessage[]) => Pass;
  /** Does the answer cite a real source it was given? Left out when it may come from anywhere, such as HorseGPT's own help. */
  sourced?: (text: string) => boolean;
  stopped: () => boolean; hasTime: () => boolean;
};
export const NOT_MATCHED = "\n\nSome names or numbers here could not be matched to a source. Check them before you rely on them.";
const HOLDS = /^\W*ok\b\W*$/i;
const SHORTEST_REWRITE = 0.4; // a "rewrite" shorter than this share of the answer is a remark about it, not an answer
const CHECKING: AnswerEvent = { type: "tool", name: "check_answer" };

/** Writes the answer, then reads it against what the lookups gave back. The member reads the first one meanwhile. */
export async function* checkedParts(so: Written, c: Checks): AsyncGenerator<AnswerEvent> {
  const talk = [...c.asked];
  const again = (pass: Pass) => async () => c.writeNow([...talk, ...await pass.responseMessages]);
  const fromMemory = () => !so.button && (onlyPromises(so.text) || !so.looked && !!c.sourced && !c.sourced(so.text));

  let pass = c.start({ messages: talk, tools: true });
  yield* writtenParts(so, pass, again(pass), c.stopped, c.lookups, c.beside);
  if (so.cut) return;

  if (fromMemory()) {
    so.trace.push("check:unread");
    if (!c.hasTime()) { yield { type: "text", text: NOT_MATCHED }; return; }
    const before = so.text;
    talk.push(...await pass.responseMessages);
    const round = lookItUp(talk);
    talk.push(...round.messages.slice(talk.length));
    yield CHECKING;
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
      yield { type: "text", text: before + NOT_MATCHED };
      return;
    }
  }

  const given = [c.given, ...so.given].join("\n");
  const missing = unsupported(so.text, given);
  so.trace.push(`check:${missing.length}`);
  if (!missing.length && !so.looked) return;
  if (!c.hasTime()) { if (missing.length) yield { type: "text", text: NOT_MATCHED }; return; }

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
  const better = !second.cut && !HOLDS.test(second.text) && second.text.length >= so.text.length * SHORTEST_REWRITE;
  so.trace.push(second.cut ? "review:cut" : better ? "review:rewritten" : "review:ok");
  if (!better) {
    if (second.cut && missing.length) yield { type: "text", text: NOT_MATCHED };
    return;
  }
  so.text = second.text; so.outLen += second.outLen;
  yield { type: "step" };
  // What the software named and the AI kept, it kept because a source says it in other words.
  const stillMissing = unsupported(second.text, given).some((item) => !missing.includes(item));
  yield { type: "text", text: second.text + (stillMissing ? NOT_MATCHED : "") };
}
