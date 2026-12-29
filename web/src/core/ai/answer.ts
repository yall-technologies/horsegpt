import "server-only";
import { generateText, isStepCount } from "ai";
import { memberLabel } from "./model-route";
import { presetLabels } from "./pool/presets";
import { recordUsage } from "./usage";
import { NoModelAvailable, charsIn } from "./models";
import { routeOf, stepTools, type AnswerOpts } from "./answer-opts";
import { askAgain, isWritten, withoutLookupCode } from "./written-answer";
import { sumTokens } from "./sum-tokens";
import { trySlots } from "./try-slots";
import { neverLooked } from "./service-down";
import { plainError } from "./plain-error";
import { liveDials } from "./live-dials";
import { BACKUP_BADGE } from "./failover";

export async function answer(opts: AnswerOpts) {
  const errors: string[] = [];
  let untouched = true;
  const dials = await liveDials();
  const route = routeOf(opts, dials);
  for await (const { slot } of trySlots(route, opts.job)) {
    const t0 = Date.now();
    try {
      const base = { model: slot.model, system: opts.system, maxRetries: 0, timeout: slot.timeoutMs ?? dials.wholeReplyMs };
      const first = await generateText({ ...base, messages: opts.messages, tools: opts.tools, stopWhen: isStepCount(dials.maxSteps), prepareStep: stepTools(dials) });
      const again = isWritten(first.text) ? null : await generateText({ ...base, messages: askAgain(opts.messages, first.responseMessages) });
      const said = (again ?? first).text;
      const text = isWritten(said) ? withoutLookupCode(said) : "";
      const tokens = sumTokens([first.totalUsage, again?.totalUsage]);
      const backup = errors.length > 0;
      await recordUsage({ provider: slot.provider, model: slot.modelId, billing: slot.billing, account: slot.account, route, job: "chat", ...tokens, inChars: charsIn(opts), outChars: text.length, ms: Date.now() - t0, outcome: backup ? "backup" : "ok" }, opts.usage);
      const label = memberLabel(opts.choice, await presetLabels());
      return { text, steps: first.steps, model: slot.modelId, backup, modelLabel: backup ? `${label} · ${BACKUP_BADGE}` : label };
    } catch (e) {
      slot.failed?.(e);
      if (!neverLooked(e)) untouched = false;
      errors.push(`${slot.label}: ${plainError(e)}`);
      await recordUsage({ provider: slot.provider, model: slot.modelId, billing: slot.billing, account: slot.account, route, job: "chat", ms: Date.now() - t0, outcome: "failed" }, opts.usage);
    }
  }
  throw new NoModelAvailable(errors.join(" | "), { untouched });
}
