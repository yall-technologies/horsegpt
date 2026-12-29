import "server-only";
import { generateText, type ModelMessage } from "ai";
import { z } from "zod";
import type { ModelChoice } from "./model-route";
import { liveNumbers } from "@core/policy/live";
import { recordUsage, type UsageCtx } from "./usage";
import { NoModelAvailable } from "./models";
import { trySlots } from "./try-slots";
import type { AiJob } from "./pool";
import { neverLooked, serviceDown } from "./service-down";
import { plainError } from "./plain-error";
import { SAFETY_STOP } from "./failover";
import { parseJsonObject } from "./parse-json";

const MS = 1000;

// Fills a schema from one message (text, a photo or a PDF), starting with the vision model.
// Used by smart uploads to read papers. Ollama ignores JSON schemas, so (like extractJson) the shape goes in the
// instructions and the reply is parsed and checked here.
export async function readStructured<T extends z.ZodType>(opts: { job: AiJob; system: string; messages: ModelMessage[]; schema: T; choice?: ModelChoice; usage?: UsageCtx; repair?: (raw: unknown) => unknown }) {
  const errors: string[] = [];
  let down = true, untouched = true;
  const { ai_paper_reply_seconds: wait } = await liveNumbers(["ai_paper_reply_seconds"] as const);
  // A model Admin says can't see pictures is never sent one: it would refuse it, or guess.
  const picture = opts.messages.some((m) => typeof m.content !== "string" && m.content.some((c) => c.type === "file" || c.type === "image"));
  const shape = JSON.stringify(z.toJSONSchema(opts.schema));
  const system = `${opts.system}\nReply with ONLY one JSON object, no other words, that matches this JSON schema:\n${shape}`;
  for await (const { slot } of trySlots("vision", opts.job, picture ? (s) => s.readsImages !== false : undefined)) {
    const t0 = Date.now();
    try {
      const result = await generateText({ model: slot.model, system, messages: opts.messages, maxRetries: 0, timeout: slot.timeoutMs ?? wait * MS });
      await recordUsage({ provider: slot.provider, model: slot.modelId, billing: slot.billing, account: slot.account, route: "vision", job: "read", inputTokens: result.totalUsage.inputTokens, outputTokens: result.totalUsage.outputTokens, ms: Date.now() - t0 }, opts.usage);
      const raw = parseJsonObject(result.text);
      let checked = opts.schema.safeParse(raw);
      if (!checked.success && opts.repair && raw) checked = opts.schema.safeParse(opts.repair(raw));
      if (checked.success) return { output: checked.data as z.infer<T>, model: slot.modelId };
      down = untouched = false;
      errors.push(`${slot.label}: reply did not match the schema${raw ? ` (${checked.error.issues.slice(0, 2).map((i) => `${i.path.join(".")}: ${i.code}`).join("; ")})` : " (not JSON)"}`);
      if (result.finishReason === SAFETY_STOP) break; // its safety rules said no: another AI isn't asked instead
    } catch (e) {
      slot.failed?.(e);
      if (!serviceDown(e)) down = false;
      if (!neverLooked(e)) untouched = false;
      errors.push(`${slot.label}: ${plainError(e)}`);
      await recordUsage({ provider: slot.provider, model: slot.modelId, billing: slot.billing, account: slot.account, route: "vision", job: "read", ms: Date.now() - t0, outcome: "failed" }, opts.usage);
    }
  }
  throw new NoModelAvailable(errors.join(" | "), { down, untouched });
}
