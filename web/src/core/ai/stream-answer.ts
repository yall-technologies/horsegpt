import "server-only";
import { streamText, isStepCount } from "ai";
import { memberLabel } from "./model-route";
import { recordUsage } from "./usage";
import { NoModelAvailable, charsIn, slots, FIRST_CHUNK_MS } from "./models";
import { fitsContext } from "./port/fits-context";
import { routeOf, type AnswerOpts } from "./answer-opts";

export type AnswerEvent =
  | { type: "step" } // a new model step starts: text from earlier steps was only thinking out loud
  | { type: "text"; text: string }
  | { type: "tool"; name: string }
  | { type: "tool-done"; name: string }
  | { type: "done"; model: string; modelLabel: string };

// Same as answer(), streamed piece by piece. Falls through to the next model only if the current one
// fails before it has written any answer text.
export async function* streamAnswer(opts: AnswerOpts & { signal: AbortSignal }): AsyncGenerator<AnswerEvent> {
  const errors: string[] = [];
  const route = routeOf(opts);
  if (opts.own?.maxContext && !fitsContext(charsIn(opts), { max_context: opts.own.maxContext })) {
    throw new NoModelAvailable("This conversation is longer than your own model can take.");
  }
  for (const slot of await slots(route, opts.own)) {
    let wrote = false, outLen = 0;
    const trace: string[] = [];
    const t0 = Date.now();
    const used = (r: ReturnType<typeof streamText>) => r.totalUsage.then((u) => ({ inputTokens: u.inputTokens, outputTokens: u.outputTokens }), () => ({ inputTokens: 0, outputTokens: 0 }));
    let result: ReturnType<typeof streamText> | null = null;
    try {
      result = streamText({
        model: slot.model,
        system: opts.system,
        messages: opts.messages,
        tools: opts.tools,
        stopWhen: isStepCount(10),
        // The last two steps may not call tools, so a long lookup always ends in a written answer.
        prepareStep: ({ stepNumber }) => (stepNumber >= 8 ? { toolChoice: "none" as const } : undefined),
        maxRetries: 0,
        timeout: { totalMs: 100_000, firstChunkMs: FIRST_CHUNK_MS },
        abortSignal: opts.signal,
        onError: () => {}, // errors arrive in the stream below
      });
      for await (const part of result.fullStream) {
        if (part.type === "start-step") yield { type: "step" };
        else if (part.type === "text-delta") { if (part.text) { wrote = true; outLen += part.text.length; yield { type: "text", text: part.text }; } }
        else if (part.type === "tool-call") yield { type: "tool", name: part.toolName };
        else if (part.type === "tool-result") yield { type: "tool-done", name: part.toolName };
        else if (part.type === "tool-error") { trace.push(`${part.toolName}:error:${String((part.error as Error)?.message ?? part.error).slice(0, 120)}`); yield { type: "tool-done", name: part.toolName }; }
        else if (part.type === "finish-step") trace.push(`step:${part.finishReason}`);
        else if (part.type === "error") throw part.error instanceof Error ? part.error : new Error(String(part.error));
      }
      if (opts.signal.aborted) throw new Error("stopped");
      // One line per answer for the logs: how the steps ended, which tools failed and the total time. No member text.
      console.info("chat steps", slot.label, wrote ? "wrote" : "no-text", `${Date.now() - t0}ms`, trace.join(" "));
      await recordUsage({ label: slot.label, billing: slot.billing, route, job: "chat", ...(await used(result)), inChars: charsIn(opts), outChars: outLen, ms: Date.now() - t0, outcome: errors.length ? "backup" : "ok" }, opts.usage);
      yield { type: "done", model: `${slot.label} · ${route}`, modelLabel: memberLabel(opts.choice) };
      return;
    } catch (e) {
      const stopped = opts.signal.aborted;
      await recordUsage({ label: slot.label, billing: slot.billing, route, job: "chat", ...(result ? await used(result) : {}), inChars: charsIn(opts), outChars: outLen, ms: Date.now() - t0, outcome: stopped ? "stopped" : "failed" }, opts.usage);
      if (stopped || wrote) throw e;
      errors.push(`${slot.label}: ${(e as Error).message.slice(0, 200)}`);
      console.error("model failed, trying next", slot.label, (e as Error).message.slice(0, 200));
    }
  }
  throw new NoModelAvailable(errors.join(" | "));
}
