import "server-only";
import { generateText, type ModelMessage } from "ai";
import { z } from "zod";
import type { ModelChoice } from "./model-route";
import { recordUsage, type UsageCtx } from "./usage";
import { NoModelAvailable } from "./models";
import { trySlots } from "./try-slots";
import { serviceDown } from "./service-down";
import { parseJsonObject } from "./parse-json";

// Fills a schema from one message (text, a photo or a PDF), starting with the vision model.
// Used by smart uploads to read papers. Ollama ignores JSON schemas, so (like extractJson) the shape goes in the
// instructions and the reply is parsed and checked here. A model that can't read the input is skipped.
export async function readStructured<T extends z.ZodType>(opts: { system: string; messages: ModelMessage[]; schema: T; choice?: ModelChoice; usage?: UsageCtx; repair?: (raw: unknown) => unknown }) {
  const errors: string[] = [];
  let down = true;
  const shape = JSON.stringify(z.toJSONSchema(opts.schema));
  const system = `${opts.system}\nReply with ONLY one JSON object, no other words, that matches this JSON schema:\n${shape}`;
  for await (const { slot } of trySlots("vision")) {
    const t0 = Date.now();
    try {
      const result = await generateText({ model: slot.model, system, messages: opts.messages, maxRetries: 0, timeout: 55_000 });
      await recordUsage({ label: slot.label, billing: slot.billing, account: slot.account, route: "vision", job: "read", inputTokens: result.totalUsage.inputTokens, outputTokens: result.totalUsage.outputTokens, ms: Date.now() - t0 }, opts.usage);
      const raw = parseJsonObject(result.text);
      let checked = opts.schema.safeParse(raw);
      if (!checked.success && opts.repair && raw) checked = opts.schema.safeParse(opts.repair(raw));
      if (checked.success) return { output: checked.data as z.infer<T>, model: slot.label };
      // Test copy only: keeps a reply that did not fit, so the cause can be seen. The papers are made up.
      ((globalThis as { misfits?: string[] }).misfits ??= []).push(result.text.slice(0, 20_000));
      down = false;
      errors.push(`${slot.label}: reply did not match the schema${raw ? ` (${checked.error.issues.slice(0, 2).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")})` : " (not JSON)"}`);
    } catch (e) {
      slot.failed?.(e);
      if (!serviceDown(e)) down = false;
      errors.push(`${slot.label}: ${(e as Error).message.slice(0, 200)}`);
      await recordUsage({ label: slot.label, billing: slot.billing, account: slot.account, route: "vision", job: "read", ms: Date.now() - t0, outcome: "failed" }, opts.usage);
    }
  }
  throw new NoModelAvailable(errors.join(" | "), down);
}
