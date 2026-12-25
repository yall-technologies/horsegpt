import "server-only";
import { streamText, isStepCount } from "ai";
import { memberLabel } from "./model-route";
import { presetLabels } from "./pool/presets";
import { recordUsage } from "./usage";
import { NoModelAvailable, charsIn, FIRST_CHUNK_MS } from "./models";
import { routeOf, stepTools, type AnswerOpts } from "./answer-opts";
import { askAgain, isWritten, withoutLookupCode } from "./written-answer";
import { partsOf } from "./parts-of";
import { sumTokens } from "./sum-tokens";
import { trySlots } from "./try-slots";
import { liveDials } from "./live-dials";
import { BACKUP_BADGE, hasOtherProvider, nextProvider, providerOf } from "./failover";

const BARE_120 = 120;
const ERROR_CHARS = 200;
// For the whole answer, every model tried included: the chat route is cut off at 120 seconds.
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
  const endsAt = Date.now() + TOTAL_STREAM_MS;
  const dials = await liveDials();
  const route = routeOf(opts, dials);
  let failedProvider: string | null = null;
  for await (const { slot, labels } of trySlots(route)) {
    if (Date.now() >= endsAt) break;
    const kind = providerOf(slot.label);
    const otherProvider = hasOtherProvider(labels, failedProvider);
    if (failedProvider && nextProvider(failedProvider) && otherProvider && kind === failedProvider) continue;
    let wrote = false, outLen = 0;
    const trace: string[] = [];
    const t0 = Date.now();
    const passes: ReturnType<typeof streamText>[] = [];
    const used = async () => sumTokens(await Promise.all(passes.map((r) => r.totalUsage.then((u) => u, () => undefined))));
    try {
      const base = () => ({ model: slot.model, system: opts.system, maxRetries: 0, abortSignal: opts.signal, onError: () => {}, // errors arrive in the stream below
        timeout: { totalMs: Math.max(1, endsAt - Date.now()), firstChunkMs: FIRST_CHUNK_MS } });
      const first = streamText({ ...base(), messages: opts.messages, tools: opts.tools, stopWhen: isStepCount(dials.maxSteps), prepareStep: stepTools(dials) });
      passes.push(first);
      // One more pass, without tools, when the first ended in lookup code or nothing to read.
      const again = async () => { const r = streamText({ ...base(), messages: askAgain(opts.messages, await first.responseMessages) }); passes.push(r); return r; };
      const lookups = Object.keys(opts.tools ?? {});
      let raw = "", shown = "";
      for await (const part of partsOf(first, () => !opts.signal.aborted && !isWritten(raw, lookups), again)) {
        if (part.type === "start-step") { raw = shown = ""; yield { type: "step" }; }
        else if (part.type === "text-delta") {
          raw += part.text;
          const clean = withoutLookupCode(raw, lookups, true), text = clean.slice(shown.length);
          if (text) { shown = clean; wrote = true; outLen += text.length; yield { type: "text", text }; }
        }
        else if (part.type === "tool-call") yield { type: "tool", name: part.toolName };
        else if (part.type === "tool-result") yield { type: "tool-done", name: part.toolName };
        else if (part.type === "tool-error") { trace.push(`${part.toolName}:error:${String((part.error as Error)?.message ?? part.error).slice(0, BARE_120)}`); yield { type: "tool-done", name: part.toolName }; }
        else if (part.type === "finish-step") trace.push(`step:${part.finishReason}`);
        else if (part.type === "error") throw part.error instanceof Error ? part.error : new Error(String(part.error));
      }
      if (opts.signal.aborted) throw new Error("stopped");
      const last = withoutLookupCode(raw, lookups).slice(shown.length); // what was held back in case it was a lookup's name
      if (last) { wrote = true; outLen += last.length; yield { type: "text", text: last }; }
      if (!isWritten(raw, lookups)) yield { type: "step" }; // still nothing to read: clear the screen, the chat says so in plain words
      // One line per answer for the logs: how the steps ended, which tools failed and the total time. No member text.
      console.info("chat steps", slot.label, wrote ? "wrote" : "no-text", `${Date.now() - t0}ms`, trace.join(" "));
      const backup = errors.length > 0;
      await recordUsage({ label: slot.label, billing: slot.billing, account: slot.account, route, job: "chat", ...(await used()), inChars: charsIn(opts), outChars: outLen, ms: Date.now() - t0, outcome: backup ? "backup" : "ok" }, opts.usage);
      const label = memberLabel(opts.choice, await presetLabels());
      yield { type: "done", model: `${slot.label} · ${route}`, modelLabel: backup ? `${label} · ${BACKUP_BADGE}` : label };
      return;
    } catch (e) {
      const stopped = opts.signal.aborted;
      await recordUsage({ label: slot.label, billing: slot.billing, account: slot.account, route, job: "chat", ...(await used()), inChars: charsIn(opts), outChars: outLen, ms: Date.now() - t0, outcome: stopped ? "stopped" : "failed" }, opts.usage);
      if (stopped || wrote) throw e;
      slot.failed?.(e);
      failedProvider = kind;
      errors.push(`${slot.label}: ${(e as Error).message.slice(0, ERROR_CHARS)}`);
      console.error("model failed, trying next", slot.label, (e as Error).message.slice(0, ERROR_CHARS));
    }
  }
  throw new NoModelAvailable(errors.join(" | "));
}
