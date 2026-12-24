import "server-only";
import { streamText, isStepCount } from "ai";
import { memberLabel } from "./model-route";
import { presetLabels } from "./pool/presets";
import { recordUsage } from "./usage";
import { NoModelAvailable, charsIn, slots, FIRST_CHUNK_MS } from "./models";
import { routeOf, toolsStopAt, type AnswerOpts } from "./answer-opts";
import { liveDials } from "./live-dials";
import { firstWordLimit } from "./first-word";
import { BACKUP_BADGE, hasOtherProvider, nextProvider, providerOf } from "./failover";

const BARE_120 = 120;
const ERROR_CHARS = 200;
const TOTAL_STREAM_MS = 100_000;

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
  const dials = await liveDials();
  const route = routeOf(opts, dials);
  const allSlots = await slots(route);
  const allLabels = allSlots.map((s) => s.label);
  let failedProvider: string | null = null;
  for (const slot of allSlots) {
    const kind = providerOf(slot.label);
    const otherProvider = hasOtherProvider(allLabels, failedProvider);
    if (failedProvider && nextProvider(failedProvider) && otherProvider && kind === failedProvider) continue;
    let wrote = false, outLen = 0;
    const trace: string[] = [];
    const t0 = Date.now();
    const used = (r: ReturnType<typeof streamText>) => r.totalUsage.then((u) => ({ inputTokens: u.inputTokens, outputTokens: u.outputTokens }), () => ({ inputTokens: 0, outputTokens: 0 }));
    let result: ReturnType<typeof streamText> | null = null;
    const first = firstWordLimit(FIRST_CHUNK_MS, opts.signal);
    try {
      result = streamText({
        model: slot.model,
        system: opts.system,
        messages: opts.messages,
        tools: opts.tools,
        stopWhen: isStepCount(dials.maxSteps),
        prepareStep: ({ stepNumber }) => (stepNumber >= toolsStopAt(dials) ? { toolChoice: "none" as const } : undefined),
        maxRetries: 0,
        timeout: { totalMs: TOTAL_STREAM_MS },
        abortSignal: first.signal,
        onError: () => {}, // errors arrive in the stream below
      });
      first.wait();
      for await (const part of result.fullStream) {
        first.saw(part);
        if (part.type === "start-step") yield { type: "step" };
        else if (part.type === "text-delta") { if (part.text) { wrote = true; outLen += part.text.length; yield { type: "text", text: part.text }; } }
        else if (part.type === "tool-call") yield { type: "tool", name: part.toolName };
        else if (part.type === "tool-result") yield { type: "tool-done", name: part.toolName };
        else if (part.type === "tool-error") { trace.push(`${part.toolName}:error:${String((part.error as Error)?.message ?? part.error).slice(0, BARE_120)}`); yield { type: "tool-done", name: part.toolName }; }
        else if (part.type === "finish-step") trace.push(`step:${part.finishReason}`);
        else if (part.type === "abort") throw new Error(`stopped early: ${part.reason ?? "no answer in time"}`); // out of time is a failure, so the next model gets its turn
        else if (part.type === "error") throw part.error instanceof Error ? part.error : new Error(String(part.error));
      }
      first.done();
      if (opts.signal.aborted) throw new Error("stopped");
      // One line per answer for the logs: how the steps ended, which tools failed and the total time. No member text.
      console.info("chat steps", slot.label, wrote ? "wrote" : "no-text", `${Date.now() - t0}ms`, trace.join(" "));
      const backup = errors.length > 0;
      await recordUsage({ label: slot.label, billing: slot.billing, account: slot.account, route, job: "chat", ...(await used(result)), inChars: charsIn(opts), outChars: outLen, ms: Date.now() - t0, outcome: backup ? "backup" : "ok" }, opts.usage);
      const label = memberLabel(opts.choice, await presetLabels());
      yield { type: "done", model: `${slot.label} · ${route}`, modelLabel: backup ? `${label} · ${BACKUP_BADGE}` : label };
      return;
    } catch (e) {
      first.done();
      const stopped = opts.signal.aborted;
      await recordUsage({ label: slot.label, billing: slot.billing, account: slot.account, route, job: "chat", ...(result ? await used(result) : {}), inChars: charsIn(opts), outChars: outLen, ms: Date.now() - t0, outcome: stopped ? "stopped" : "failed" }, opts.usage);
      if (stopped || wrote) throw e;
      failedProvider = kind;
      errors.push(`${slot.label}: ${(e as Error).message.slice(0, ERROR_CHARS)}`);
      console.error("model failed, trying next", slot.label, (e as Error).message.slice(0, ERROR_CHARS));
    }
  }
  throw new NoModelAvailable(errors.join(" | "));
}
