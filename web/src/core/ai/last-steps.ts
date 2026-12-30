// The last steps of an answer get no lookups, so a long search always ends in a written answer. They are sent without
// any tools: offering tools and forbidding them (toolChoice "none") threw the whole answer away when a model asked for
// one more anyway.
import type { ModelMessage } from "ai";
import { WRITE_NOW } from "./written-answer.ts";

type Dials = { writeNow?: ModelMessage; maxSteps: number; lookupMs?: number };
type Step = { toolCalls: readonly { invalid?: boolean }[] };
const TOOL_FREE_LAST_STEPS = 2;
const MOST_UNKNOWN = 2; // steps that asked for a lookup that doesn't exist: more only use up the time
const toolsStopAt = (d: Dials) => Math.max(0, d.maxSteps - TOOL_FREE_LAST_STEPS);

/** Lookups end after so many steps, so much time or two lookups that don't exist, whichever comes first. Make one per try: it holds the start time. */
export const stepTools = (d: Dials, now: () => number = Date.now) => {
  const lookupsEnd = now() + (d.lookupMs ?? Infinity);
  let told = false;
  return ({ stepNumber, messages, steps = [] }: { stepNumber: number; messages: ModelMessage[]; steps?: readonly Step[] }) => {
    const lost = steps.filter((s) => s.toolCalls.some((call) => call.invalid)).length >= MOST_UNKNOWN;
    if (!told && !lost && stepNumber < toolsStopAt(d) && now() < lookupsEnd) return undefined;
    // The note is added once: the messages of a step carry on into the next.
    const first = !told && stepNumber > 0;
    told = true;
    return first ? { activeTools: [], messages: [...messages, d.writeNow ?? WRITE_NOW] } : { activeTools: [] };
  };
};
