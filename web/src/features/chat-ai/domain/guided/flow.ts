// One message through the whole guided flow: is it something to do, or a question about the member's own records?
// Pure, so the app, the unit tests and the Mac Studio run the same code.
import type { Say } from "../../../../core/ai/guided/index.ts";
import { act, type ActDeps, type ActResult, type Turn } from "./actions/index.ts";
import { answerOwn, type Answer, type GuidedContext } from "./question.ts";
import type { MyRecords } from "./records.ts";

export type FlowDeps = { act: ActDeps; question: GuidedContext; records: (message: string, before: string) => Promise<MyRecords> };
export type FlowResult = { did: Exclude<ActResult, "not an order"> } | { answer: Exclude<Answer, string> } | "don't have it" | "not mine";

const lastAsked = (before: readonly Turn[]) => before.findLast((turn) => turn.role === "user")?.content ?? "";

export async function guidedFlow(say: Say, message: string, before: readonly Turn[], deps: FlowDeps): Promise<FlowResult> {
  const done = await act(say, message, before, deps.act);
  if (done !== "not an order") return { did: done };
  const prior = lastAsked(before);
  const answer = await answerOwn(say, message, prior, await deps.records(message, prior), deps.question);
  return typeof answer === "string" ? answer : { answer };
}
