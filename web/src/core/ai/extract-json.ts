import "server-only";
import { generateText } from "ai";
import type { Route } from "./model-route";
import { liveNumbers } from "@core/policy/live";
import { recordUsage, type UsageCtx } from "./usage";
import { NoModelAvailable, charsIn } from "./models";
import type { AiJob } from "./pool";
import { trySlots } from "./try-slots";
import { neverLooked } from "./service-down";
import { plainError } from "./plain-error";
import { SAFETY_STOP } from "./failover";

const MS = 1000;

// Asks for JSON and returns the parsed object, with the quick model first (then the others). Ollama's OpenAI-style
// door ignores JSON schemas, so the shape goes in the instructions and the reply is parsed here. Used by the horse
// wiki to pull facts out of web pages after an answer. A reply that is not JSON moves on to the next model.
export async function extractJson(opts: { job: AiJob; system: string; prompt: string; route?: Route; parse: (text: string) => unknown | null; usage?: UsageCtx }) {
  const errors: string[] = [];
  let untouched = true;
  const route = opts.route ?? "fast";
  const { ai_whole_reply_seconds: wait } = await liveNumbers(["ai_whole_reply_seconds"] as const);
  for await (const { slot } of trySlots(route, opts.job)) {
    const t0 = Date.now();
    try {
      const result = await generateText({ model: slot.model, system: opts.system, prompt: opts.prompt, maxRetries: 0, timeout: slot.timeoutMs ?? wait * MS });
      await recordUsage({ provider: slot.provider, model: slot.modelId, billing: slot.billing, account: slot.account, route, job: "extract", inputTokens: result.totalUsage.inputTokens, outputTokens: result.totalUsage.outputTokens, inChars: charsIn(opts), outChars: result.text.length, ms: Date.now() - t0 }, opts.usage);
      const out = opts.parse(result.text);
      if (out !== null) return { output: out, model: slot.modelId };
      untouched = false;
      errors.push(`${slot.label}: reply was not JSON`);
      if (result.finishReason === SAFETY_STOP) break; // its safety rules said no: another AI isn't asked instead
    } catch (e) {
      slot.failed?.(e);
      if (!neverLooked(e)) untouched = false;
      errors.push(`${slot.label}: ${plainError(e)}`);
      await recordUsage({ provider: slot.provider, model: slot.modelId, billing: slot.billing, account: slot.account, route, job: "extract", ms: Date.now() - t0, outcome: "failed" }, opts.usage);
    }
  }
  throw new NoModelAvailable(errors.join(" | "), { untouched });
}
