// A reply to one of our questions. Nothing is stored: the earlier message is read again, and if it asks the very
// same question, the reply fills that one thing. Up to three questions deep.
import { rank, leftOver } from "../../../../../core/ai/guided/index.ts";
import { backsOut, isOrder } from "./order.ts";
import { isQuestion } from "../../is-question.ts";
import { readOne, type Read, type State } from "./read-one.ts";
import type { ActDeps, Turn } from "./types.ts";

const DEEP = 3;
const YES = /^\s*(?:yes|yep|yeah|yup|sure|please do|yes please|ok|okay|do it|go ahead|save it|please)(?:[,.]? (?:please|save it|do it))?[.!]*\s*$/i;
const NO = /^\s*(?:no|nope|nah|no thanks|no thank you)[.!]*\s*$/i;

/** The state after one reply, or null when the reply doesn't answer the question. */
function answered(read: Read, reply: string, state: State, deps: ActDeps): State | null {
  if (read.field === "save") return YES.test(reply) ? { ...state, ordered: true } : null;
  if (backsOut(reply) || isOrder(reply, deps.questionWords) || isQuestion(reply, deps.questionWords)) return null;
  if (read.field === "action") {
    const best = rank(reply, (read.choices ?? []).map((c) => ({ id: c.key, words: [...("words" in c ? c.words : []), ...leftOver(c.asks, [], ["a", "the", "to", "or", "on", "that"]).words] })));
    return best[0] && best[0].score > (best[1]?.score ?? 0) ? { ...state, key: best[0].id } : null;
  }
  if (!read.field || read.field === "again" || read.field === "extra") return null;
  return { ...state, answers: { ...state.answers, [read.field]: reply } };
}

const asked = (read: Read): string | null => (typeof read.result === "object" && "ask" in read.result ? read.result.ask : null);

/** Replays `depth` earlier questions. Null when this message isn't an answer to them. */
async function replay(message: string, before: readonly Turn[], depth: number, deps: ActDeps): Promise<Read | null> {
  const from = before.length - 2 * depth;
  if (from < 0) return null;
  const turns = before.slice(from);
  if (turns.some((t, i) => t.role !== (i % 2 ? "assistant" : "user"))) return null;
  let state: State = { answers: {}, ordered: false };
  let read = await readOne(turns[0]!.content, deps, state);
  for (let k = 0; k < depth; k++) {
    if (asked(read) !== turns[2 * k + 1]!.content) return null;
    const reply = k < depth - 1 ? turns[2 * k + 2]!.content : message;
    if (read.field === "save" && NO.test(reply) && k === depth - 1) return { result: { say: "Okay, I won't save it." } };
    const next = answered(read, reply, state, deps);
    if (!next) return null;
    state = next;
    const again = await readOne(turns[0]!.content, deps, state);
    // The same question again means the reply didn't read.
    if (asked(again) === asked(read)) return null;
    read = again;
  }
  return read;
}

/** The read of the earlier message with this reply in it, or null when it is a new message. */
export async function replyTo(message: string, before: readonly Turn[], deps: ActDeps): Promise<Read | null> {
  if (before[before.length - 1]?.role !== "assistant") return null;
  for (let depth = DEEP; depth > 0; depth--) {
    const read = await replay(message, before, depth, deps);
    if (read) return read;
  }
  return null;
}
