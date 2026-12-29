// One message through the whole guided flow: is it something to do, or a question about the member's own records?
// Pure, so the app, the unit tests and the Mac Studio run the same code.
import type { Say } from "./pieces/index.ts";
import { act, type ActDeps, type ActResult, type Turn } from "./actions/index.ts";
import { answerOwn, answersIt, shortAsk, type Answer, type GuidedContext } from "./question.ts";
import type { MyRecords } from "./records.ts";
import { agreed } from "./cards/hints.ts";
import type { Subject } from "./cards/words.ts";

export type FlowDeps = { act: ActDeps; question: GuidedContext; /** `extra`: subjects to read as well, once the AI has said what the message is about. */
  records: (message: string, before: string, extra?: readonly Subject[]) => Promise<MyRecords> };
export type FlowResult = { did: Exclude<ActResult, "not an order"> } | { answer: Exclude<Answer, string> } | "don't have it" | "not mine";

/** Where the member's question sits when our own question about it came last. */
const QUESTION_BEFORE = -2;
const lastAsked = (before: readonly Turn[]) => before.findLast((turn) => turn.role === "user")?.content ?? "";

async function own(say: Say, message: string, prior: string, deps: FlowDeps, subject?: ReturnType<typeof agreed>): Promise<FlowResult> {
  const more = (extra: readonly Subject[]) => deps.records(message, prior, extra);
  const answer = await answerOwn(say, message, prior, await deps.records(message, prior), deps.question, more, subject);
  return typeof answer === "string" ? answer : { answer };
}

export async function guidedFlow(say: Say, message: string, before: readonly Turn[], deps: FlowDeps): Promise<FlowResult> {
  // A yes to "Are you asking about ...?" goes back to the question it was about.
  const asked = before.at(-1), first = before.at(QUESTION_BEFORE);
  const subject = asked?.role === "assistant" && first?.role === "user" ? agreed(message, asked.content) : undefined;
  if (subject) return own(say, first!.content, lastAsked(before.slice(0, QUESTION_BEFORE)), deps, subject);
  const prior = lastAsked(before), records = async () => shortAsk(message) && answersIt(message, prior, await deps.records(message, prior), deps.question);
  const done = await act(say, message, before, deps.act, records);
  return done === "not an order" ? own(say, message, lastAsked(before), deps) : { did: done };
}
