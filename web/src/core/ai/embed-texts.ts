import "server-only";
import { embedMany } from "ai";
import { liveNumbers } from "@core/policy/live";
import { recordUsage, type UsageCtx } from "./usage";
import { NoModelAvailable } from "./models";
import { trySlots } from "./try-slots";
import { neverLooked } from "./service-down";

const MS = 1000;
const ERROR_CHARS = 200;

/** Turns texts into numbers for look-ups by meaning, with the models Admin put behind the preset "embed".
 *  Numbers from two models can't be compared, so only accounts that run the SAME model stand in for each other.
 *  Pass `model` to keep to the one a saved set was made with; the answer says which one was used. */
export async function embedTexts(opts: { texts: string[]; model?: string; usage?: UsageCtx }): Promise<{ vectors: number[][]; model: string }> {
  const errors: string[] = [];
  let untouched = true;
  let only = opts.model;
  const { ai_whole_reply_seconds: wait } = await liveNumbers(["ai_whole_reply_seconds"] as const);
  for await (const { slot } of trySlots("embed", "embed", (s) => s.modelId === (only ??= s.modelId))) {
    const t0 = Date.now();
    const seat = { provider: slot.provider, model: slot.modelId, billing: slot.billing, account: slot.account, route: "embed", job: "embed" };
    try {
      const r = await embedMany({ model: slot.embedder(), values: opts.texts, maxRetries: 0, abortSignal: AbortSignal.timeout(slot.timeoutMs ?? wait * MS) });
      await recordUsage({ ...seat, inputTokens: r.usage.tokens || undefined, inChars: opts.texts.join("").length, ms: Date.now() - t0, outcome: errors.length ? "backup" : "ok" }, opts.usage);
      return { vectors: r.embeddings, model: slot.modelId };
    } catch (e) {
      slot.failed?.(e);
      if (!neverLooked(e)) untouched = false;
      errors.push(`${slot.label}: ${(e as Error).message.slice(0, ERROR_CHARS)}`);
      await recordUsage({ ...seat, ms: Date.now() - t0, outcome: "failed" }, opts.usage);
    }
  }
  throw new NoModelAvailable(errors.join(" | "), { untouched });
}
