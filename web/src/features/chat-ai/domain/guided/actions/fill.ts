// Fills one action from one message. Returns the details, or one question.
import { Asking, Draft, type DraftInput } from "./draft.ts";
import { finish } from "./finish.ts";
import type { Args } from "./types.ts";
import type { Spec } from "./spec.ts";

export type Filled = { args: Args } | { ask: { field: string; text: string } };

export function fill(spec: Spec, input: DraftInput): Filled {
  const draft = new Draft(input);
  try {
    const args = finish(draft, spec, spec.fill(draft));
    return { args: Object.fromEntries(Object.entries(args).filter(([, value]) => value !== undefined)) };
  } catch (error) {
    if (error instanceof Asking) return { ask: { field: error.field, text: error.message } };
    throw error;
  }
}
