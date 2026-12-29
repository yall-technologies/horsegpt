// The whole of piece 3 as pure code. The AI's one job here is to say no: asked twice with the list shuffled, it can
// stop an action the words pointed to. It never chooses a detail, so a bad AI can't put a wrong one in.
import { pick, type Say } from "../../../../../core/ai/guided/index.ts";
import { readOne } from "./read-one.ts";
import { replyTo } from "./replies.ts";
import { SPECS } from "./specs/index.ts";
import { PAGES } from "./specs/pages.ts";
import type { ActDeps, ActResult, Turn } from "./types.ts";

const NONE_LINE = "Something else, or nothing to save";
const QUESTION = "Which of these is the member asking to have done?";

export async function act(say: Say, message: string, before: readonly Turn[], deps: ActDeps): Promise<ActResult> {
  const reply = await replyTo(message, before, deps);
  if (reply) return reply.result;
  const read = await readOne(message, deps, { answers: {}, ordered: false });
  if (read.result === "not an order" || read.field === "save") return read.result;
  const meant = read.choices ?? [...SPECS, ...PAGES].filter((s) => s.key === read.key);
  if (!meant.length) return read.result;
  const list = meant.map((c) => ({ id: c.key, text: c.asks }));
  const picked = await pick(say, { message, question: QUESTION, choices: list, none: NONE_LINE }, deps.words, deps.limits);
  return picked === "none" ? "not an order" : read.result;
}
