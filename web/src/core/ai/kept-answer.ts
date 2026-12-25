import type { StopCondition, ToolSet } from "ai";
import { FOLLOW_UPS, isWritten } from "./written-answer.ts";

// Some models write the whole answer and only then ask for the button that goes beside it. The step after that says no more
// than "tap the button below", and used to replace the answer. A step like that is the answer, so it is kept.
type Step = { text: string; tools: readonly string[] };

/** True when a step wrote an answer and asked for nothing but buttons that go beside it. */
export const besideOnly = (step: Step, beside: readonly string[]): boolean =>
  step.tools.length > 0 && step.tools.every((name) => beside.includes(name)) && isWritten(step.text);

/** The answer among what was kept and what came last. Asked to write it out in full, a model may do so: then the last one stands. */
export const fullest = (kept: string, last: string): string => (kept.length > last.length ? kept : last);

/** Ends the answer when it is already complete: the suggested questions are its last line, and only a button was asked for. */
export const answeredBeside = (beside: readonly string[]): StopCondition<ToolSet> => ({ steps }) => {
  const last = steps.at(-1);
  return !!last && last.text.includes(FOLLOW_UPS) && besideOnly({ text: last.text, tools: last.toolCalls.map((c) => c.toolName) }, beside);
};
