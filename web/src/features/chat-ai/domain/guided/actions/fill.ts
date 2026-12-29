// Fills one action from one message. Returns the details, or one question.
import { Asking, Draft, type DraftInput } from "./draft.ts";
import { finish } from "./finish.ts";
import type { Args } from "./types.ts";
import type { Spec } from "./spec.ts";

export type Filled = { args: Args | Args[] } | { ask: { field: string; text: string; taps: readonly string[] } };

export function fill(spec: Spec, input: DraftInput): Filled {
  const draft = new Draft(input);
  const set = (args: Args) => Object.fromEntries(Object.entries(args).filter(([, value]) => value !== undefined));
  try {
    const read = spec.fill(draft);
    if (!Array.isArray(read)) return { args: set(finish(draft, spec, read)) };
    // Words nothing used belong to all of them.
    const shared = finish(draft, spec, {});
    return { args: read.map((args) => set({ ...args, ...shared })) };
  } catch (error) {
    if (error instanceof Asking) return { ask: { field: error.field, text: error.message, taps: error.taps } };
    throw error;
  }
}
