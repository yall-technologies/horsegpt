import { z } from "zod";
import { type ActionSpec } from "../../domain/agent-policy";

// Everything the member's AI can do in HorseGPT, one entry per action. Each one calls the same data functions
// the app's own screens use, with the member's own sign-in, so row security decides what they may touch.
// To add an action: add an entry here (spec + input + run + undo). Inventory with every app action and its
// status: tab "AI agent actions" on the wave 1 checklist sheet.

export type Ctx = { today: string; tz: string };
export type Done = { ok: true; summary: string; result: Record<string, unknown>; link?: string } | { ok: false; error: string };
export type AgentAction<S extends z.ZodTypeAny = z.ZodTypeAny> = ActionSpec & {
  describe: string;
  input: S;
  /** One plain sentence for the card, written before it runs (confirm cards show this). */
  preview: (a: z.infer<S>, ctx: Ctx) => Promise<string | { error: string }>;
  run: (a: z.infer<S>, ctx: Ctx) => Promise<Done>;
  undo?: (result: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
};

// The registry's loose shape (each entry keeps its own exact input type through define()). Method syntax lets
// each entry's narrower input fit here without an untyped escape hatch.
export type AnyAgentAction = ActionSpec & {
  describe: string; input: z.ZodTypeAny;
  preview(a: unknown, ctx: Ctx): Promise<string | { error: string }>;
  run(a: unknown, ctx: Ctx): Promise<Done>;
  undo?: (result: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
};

export const define = <S extends z.ZodTypeAny>(a: AgentAction<S>) => a;
