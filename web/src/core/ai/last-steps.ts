// The last steps of an answer get no lookups, so a long search always ends in a written answer. They are sent without
// any tools: offering tools and forbidding them (toolChoice "none") threw the whole answer away when a model asked for
// one more anyway.
import type { ModelMessage } from "ai";
import { WRITE_NOW } from "./written-answer.ts";

type Dials = { maxSteps: number; lookupMs?: number };
const TOOL_FREE_LAST_STEPS = 2;
const toolsStopAt = (d: Dials) => Math.max(0, d.maxSteps - TOOL_FREE_LAST_STEPS);

/** Lookups end after so many steps or so much time, whichever comes first. Make one per try: it holds the start time. */
export const stepTools = (d: Dials, now: () => number = Date.now) => {
  const lookupsEnd = now() + (d.lookupMs ?? Infinity);
  let told = false;
  return ({ stepNumber, messages }: { stepNumber: number; messages: ModelMessage[] }) => {
    if (!told && stepNumber < toolsStopAt(d) && now() < lookupsEnd) return undefined;
    // The note is added once: the messages of a step carry on into the next.
    const first = !told && stepNumber > 0;
    told = true;
    return first ? { activeTools: [], messages: [...messages, WRITE_NOW] } : { activeTools: [] };
  };
};
