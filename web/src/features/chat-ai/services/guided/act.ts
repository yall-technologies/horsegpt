// Guided actions for the chat route: read the message, then hand the details to propose() as it stands.
import "server-only";
import { listHorses } from "@/lib/data/care";
import type { GuidedWords, PickLimits, Say } from "@core/ai/guided";
import { act, type ActDeps, type ActResult, type Turn } from "../../domain/guided/actions";
import type { QuestionWords } from "../../domain/is-question";
import { ctxNow } from "../ctx-now";
import { propose, type Proposed } from "../propose";
import { actLoaders } from "./act-load";

export type GuidedActInput = {
  say: Say;
  message: string;
  /** The talk before this message, oldest first. */
  before: readonly Turn[];
  /** The tool names the route switched on for this message (scopedToolNames). */
  allowed: ReadonlySet<string>;
  words: GuidedWords;
  questionWords: QuestionWords;
  limits: PickLimits;
  conversationId: string | null;
};
export type GuidedActed = { proposed: Proposed; key: string } | Exclude<ActResult, { propose: unknown }>;

export async function guidedAct(input: GuidedActInput): Promise<GuidedActed> {
  const { say, message, before, conversationId, ...rest } = input;
  const [{ today, tz }, horses] = await Promise.all([ctxNow(), listHorses()]);
  const deps: ActDeps = { ...rest, today, horses: horses.failed ? null : horses.rows, load: actLoaders(today, tz) };
  const result = await act(say, message, before, deps);
  if (result === "not an order" || !("propose" in result)) return result;
  const { key, args } = result.propose;
  return { proposed: await propose(key, args, conversationId), key };
}
