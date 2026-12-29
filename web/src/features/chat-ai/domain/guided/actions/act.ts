// The whole of piece 3 as pure code. Asked twice with the list shuffled, the AI can stop an action the
// words pointed to, or name one the words missed (net.ts). It never chooses a detail, so a bad AI can't put a wrong one in.
import { pick, type Say } from "../pieces/index.ts";
import { netKey, readNet } from "./net.ts";
import { readOne } from "./read-one.ts";
import { replyTo } from "./replies.ts";
import { SPECS } from "./specs/index.ts";
import type { ActDeps, ActResult, Turn } from "./types.ts";

const NONE_LINE = "Something else, or nothing to save";
const QUESTION = "Which of these is the member asking to have done?";

export async function act(say: Say, message: string, before: readonly Turn[], deps: ActDeps,
  /** A few words with no verb that the records answer ("vet $ this yr") are asked, not told: the AI is not offered an action for them. */
  asked: () => Promise<boolean> = async () => false): Promise<ActResult> {
  const reply = await replyTo(say, message, before, deps);
  if (reply) return reply.result;
  const read = await readOne(message, deps, { answers: {}, ordered: false });
  if (read.result === "not an order") {
    if (await asked()) return read.result;
    const key = await netKey(say, message, deps);
    return key ? (await readNet(key, message, deps, { answers: {}, ordered: false })).result : read.result;
  }
  if (read.field === "save") return read.result;
  const meant = read.choices ?? SPECS.filter((s) => s.key === read.key);
  if (!meant.length) return read.result;
  const list = meant.map((c) => ({ id: c.key, text: c.asks }));
  const picked = await pick(say, { message, question: QUESTION, choices: list, none: NONE_LINE }, deps.words, deps.limits);
  return picked === "none" ? "not an order" : read.result;
}
