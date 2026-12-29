import "server-only";
import { streamText, isStepCount, type ModelMessage } from "ai";
import { memberLabel } from "./model-route";
import { presetLabels } from "./pool/presets";
import { recordUsage } from "./usage";
import { NoModelAvailable, charsIn, FIRST_CHUNK_MS } from "./models";
import { routeOf, stepTools, type AnswerOpts } from "./answer-opts";
import { askAgain } from "./written-answer";
import type { AnswerEvent } from "./answer-event";
import { answeredBeside } from "./kept-answer";
import { checkedParts } from "./checked-parts";
import type { Round } from "./checked-again";
import { heldToFacts } from "./within-facts";
import { nothingYet } from "./written-parts";
import { sumTokens } from "./sum-tokens";
import { thinksInTime } from "./thinks-in-time";
import { rightLookup } from "./right-lookup";
import { trySlots } from "./try-slots";
import { neverLooked } from "./service-down";
import { liveDials } from "./live-dials";
import { BACKUP_BADGE, hasOtherProvider, nextProvider, providerOf } from "./failover";

export type { AnswerEvent };

const ERROR_CHARS = 200;
const askedLast = (messages: readonly ModelMessage[]) => { const last = messages.findLast((m) => m.role === "user")?.content; return typeof last === "string" ? last : ""; };
// Answers straight away: for the second reading, which copies and compares and needs no hidden thinking first. Models that
// know no such dial leave it alone; one that refuses it only loses the second reading, never the answer.
const NO_THINKING = { openaiCompatible: { reasoningEffort: "none" } };

// Same as answer(), streamed piece by piece. Falls through to the next model only if the current one
// fails before it has written any answer text.
export async function* streamAnswer(opts: AnswerOpts & { signal: AbortSignal }): AsyncGenerator<AnswerEvent> {
  const errors: string[] = [];
  let untouched = true;
  const began = Date.now();
  const dials = await liveDials();
  const checks = dials.checks, endsAt = began + checks.answerMs; // every model tried included
  const route = routeOf(opts, dials);
  let failedProvider: string | null = null;
  for await (const { slot, labels } of trySlots(route, opts.job)) {
    if (Date.now() >= endsAt) break;
    const kind = providerOf(slot.label);
    const otherProvider = hasOtherProvider(labels, failedProvider);
    if (failedProvider && nextProvider(failedProvider) && otherProvider && kind === failedProvider) continue;
    const so = nothingYet();
    const t0 = Date.now();
    const passes: ReturnType<typeof streamText>[] = [], clocks: ReturnType<typeof thinksInTime>[] = [];
    const used = async () => sumTokens(await Promise.all(passes.map((r, i) => r.totalUsage.then((u) => u.inputTokens || u.outputTokens ? u : sumTokens(clocks[i]!.spent), () => sumTokens(clocks[i]!.spent)))));
    const lookups = Object.keys(opts.tools ?? {}), beside = opts.beside ?? [];
    try {
      const base = () => ({ model: slot.model, system: opts.system, maxRetries: 0, onError: () => {}, // errors arrive in the stream below
        timeout: { totalMs: Math.max(1, endsAt - Date.now()), firstChunkMs: Math.min(FIRST_CHUNK_MS, dials.firstWordMs) } });
      const start = ({ messages, tools, think, mostTokens }: Round) => {
        const looking = { tools: opts.tools, repairToolCall: rightLookup(opts.kinds?.onlyRead ?? []), stopWhen: [isStepCount(dials.maxSteps), answeredBeside(beside)], prepareStep: stepTools(dials) };
        const clock = thinksInTime(opts.signal, endsAt - checks.leastMs - Date.now());
        const pass = streamText({ ...base(), ...(think ? clock.watch : { abortSignal: opts.signal }), messages, ...(mostTokens && !think ? { maxOutputTokens: mostTokens } : {}), ...(tools ? looking : {}), ...(think ? {} : { providerOptions: NO_THINKING }) });
        passes.push(pass);
        clocks.push(clock);
        return think ? { fullStream: pass.fullStream, get responseMessages() { return Promise.resolve(clock.said); } } : pass;
      };
      const hasTime = (least = checks.leastMs) => endsAt - Date.now() > least;
      yield* heldToFacts(checkedParts(so, checks, {
        asked: opts.messages, lookups, beside, ownListings: opts.kinds?.ownListings ?? [], sourced: opts.sourced, lookUp: opts.lookUp, factsGiven: !!opts.facts, given: [opts.system, JSON.stringify(opts.messages)].join("\n"),
        start,
        writeNow: (talk) => start({ messages: askAgain([], talk, dials.writeNow), tools: false, think: hasTime() }),
        stopped: () => opts.signal.aborted, hasTime,
      }), () => ({ facts: opts.facts ?? "", question: askedLast(opts.messages), sources: [opts.system, JSON.stringify(opts.messages), ...so.given].join("\n") }), checks, so.trace);
      // One line per answer for the logs: how the steps ended, which tools failed and the total time. No member text.
      console.info("chat steps", slot.label, so.wrote ? "wrote" : "no-text", `${Date.now() - t0}ms`, so.trace.join(" "));
      const backup = errors.length > 0;
      await recordUsage({ label: slot.label, billing: slot.billing, account: slot.account, route, job: "chat", ...(await used()), inChars: charsIn(opts), outChars: so.outLen, ms: Date.now() - t0, outcome: backup ? "backup" : "ok" }, opts.usage);
      const label = memberLabel(opts.choice, await presetLabels());
      yield { type: "done", model: `${slot.label} · ${route}`, modelLabel: backup ? `${label} · ${BACKUP_BADGE}` : label, unfinished: so.cut };
      return;
    } catch (e) {
      const stopped = opts.signal.aborted;
      await recordUsage({ label: slot.label, billing: slot.billing, account: slot.account, route, job: "chat", ...(await used()), inChars: charsIn(opts), outChars: so.outLen, ms: Date.now() - t0, outcome: stopped ? "stopped" : "failed" }, opts.usage);
      if (stopped || so.wrote) throw e;
      slot.failed?.(e);
      if (!neverLooked(e)) untouched = false;
      failedProvider = kind;
      errors.push(`${slot.label}: ${(e as Error).message.slice(0, ERROR_CHARS)}`);
      console.error("model failed, trying next", slot.label, (e as Error).message.slice(0, ERROR_CHARS));
    } finally {
      clocks.forEach((clock) => clock.done());
    }
  }
  throw new NoModelAvailable(errors.join(" | "), { untouched });
}
