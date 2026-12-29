import "server-only";
import { generateText, isStepCount } from "ai";
import { memberLabel } from "./model-route";
import { presetLabels } from "./pool/presets";
import { recordUsage } from "./usage";
import { NoModelAvailable, charsIn } from "./models";
import { routeOf, stepTools, type AnswerOpts } from "./answer-opts";
import { askAgain, isWritten, withoutLookupCode } from "./written-answer";
import { answeredBeside, besideOnly, fullest } from "./kept-answer";
import { sumTokens } from "./sum-tokens";
import { trySlots } from "./try-slots";
import { neverLooked } from "./service-down";
import { liveDials } from "./live-dials";
import { BACKUP_BADGE, hasOtherProvider, nextProvider, providerOf } from "./failover";

const ERROR_CHARS = 200;
const ANSWER_TIMEOUT_MS = 60_000;

export async function answer(opts: AnswerOpts) {
  const errors: string[] = [];
  let untouched = true;
  const dials = await liveDials();
  const route = routeOf(opts, dials);
  let failedProvider: string | null = null;
  for await (const { slot, labels } of trySlots(route, opts.job)) {
    const kind = providerOf(slot.label);
    const otherProvider = hasOtherProvider(labels, failedProvider);
    if (failedProvider && nextProvider(failedProvider) && otherProvider && kind === failedProvider) continue;
    const t0 = Date.now();
    try {
      const lookups = Object.keys(opts.tools ?? {}), beside = opts.beside ?? [];
      const base = { model: slot.model, system: opts.system, maxRetries: 0, timeout: ANSWER_TIMEOUT_MS };
      const first = await generateText({ ...base, messages: opts.messages, tools: opts.tools, stopWhen: [isStepCount(dials.maxSteps), answeredBeside(beside)], prepareStep: stepTools(dials) });
      const wrote = first.steps.filter((s) => besideOnly({ text: s.text, tools: s.toolCalls.map((c) => c.toolName) }, beside)).reduce((kept, s) => fullest(kept, s.text), first.text);
      const again = isWritten(wrote, lookups) ? null : await generateText({ ...base, messages: askAgain(opts.messages, first.responseMessages, dials.writeNow) });
      const said = again?.text ?? wrote;
      const text = isWritten(said, lookups) ? withoutLookupCode(said, lookups) : "";
      const tokens = sumTokens([first.totalUsage, again?.totalUsage]);
      const backup = errors.length > 0;
      await recordUsage({ label: slot.label, billing: slot.billing, account: slot.account, route, job: "chat", ...tokens, inChars: charsIn(opts), outChars: text.length, ms: Date.now() - t0, outcome: backup ? "backup" : "ok" }, opts.usage);
      const label = memberLabel(opts.choice, await presetLabels());
      return { text, steps: first.steps, model: `${slot.label} · ${route}`, modelLabel: backup ? `${label} · ${BACKUP_BADGE}` : label };
    } catch (e) {
      slot.failed?.(e);
      if (!neverLooked(e)) untouched = false;
      failedProvider = kind;
      errors.push(`${slot.label}: ${(e as Error).message.slice(0, ERROR_CHARS)}`);
      await recordUsage({ label: slot.label, billing: slot.billing, account: slot.account, route, job: "chat", ms: Date.now() - t0, outcome: "failed" }, opts.usage);
    }
  }
  throw new NoModelAvailable(errors.join(" | "), { untouched });
}
