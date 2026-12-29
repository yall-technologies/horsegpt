// Guided actions for the chat route: read the message, then hand the details to propose() as it stands.
import "server-only";
import { listHorses } from "@/lib/data/care";
import type { GuidedWords, PickLimits, Say } from "../../domain/guided/pieces";
import { act, type ActDeps, type ActResult, type Proposal, type Turn } from "../../domain/guided/actions";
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
export type GuidedOne = { proposed: Proposed; key: string };
/** `all` when one message asked for several records: the route shows every one. */
export type GuidedActed = GuidedOne | { all: GuidedOne[] } | Exclude<ActResult, { propose: unknown }>;

/** In order, stopping at the first that isn't taken. */
async function proposeAll(list: readonly Proposal[], conversationId: string | null): Promise<GuidedOne[]> {
  const out: GuidedOne[] = [];
  for (const { key, args } of list) {
    const proposed = await propose(key, args, conversationId, { always: true });
    out.push({ proposed, key });
    if (proposed.state === "refused" || proposed.state === "failed") break;
  }
  return out;
}

export async function guidedAct(input: GuidedActInput): Promise<GuidedActed> {
  const { say, message, before, conversationId, ...rest } = input;
  const [{ today, tz }, horses] = await Promise.all([ctxNow(), listHorses()]);
  const deps: ActDeps = { ...rest, today, horses: horses.failed ? null : horses.rows, load: actLoaders(today, tz) };
  const result = await act(say, message, before, deps);
  if (result === "not an order" || !("propose" in result)) return result;
  if (Array.isArray(result.propose)) return { all: await proposeAll(result.propose, conversationId) };
  return (await proposeAll([result.propose], conversationId))[0]!;
}
