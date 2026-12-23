// The last steps of an answer get no lookups, so a long search always ends in a written answer. They are sent without
// any tools: offering tools and forbidding them (toolChoice "none") threw the whole answer away when a model asked for
// one more anyway.
type Dials = { maxSteps: number };
const TOOL_FREE_LAST_STEPS = 2;
const toolsStopAt = (d: Dials) => Math.max(0, d.maxSteps - TOOL_FREE_LAST_STEPS);
export const stepTools = (d: Dials) => ({ stepNumber }: { stepNumber: number }) =>
  (stepNumber >= toolsStopAt(d) ? { activeTools: [] } : undefined);
