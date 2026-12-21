import "server-only";
import { generateText, isStepCount } from "ai";
import { memberLabel } from "./model-route";
import { presetLabels } from "./pool/presets";
import { recordUsage } from "./usage";
import { NoModelAvailable, charsIn, slots } from "./models";
import { routeOf, toolsStopAt, type AnswerOpts } from "./answer-opts";
import { liveDials } from "./live-dials";
import { BACKUP_BADGE, nextProvider } from "./failover";

const ERROR_CHARS = 200;

function providerOf(label: string): string {
  return label.split("/")[0] ?? label;
}

export async function answer(opts: AnswerOpts) {
  const errors: string[] = [];
  const dials = await liveDials();
  const route = routeOf(opts, dials);
  let failedProvider: string | null = null;
  for (const slot of await slots(route)) {
    const kind = providerOf(slot.label);
    if (failedProvider && nextProvider(failedProvider) && kind !== nextProvider(failedProvider) && kind === failedProvider) continue;
    const t0 = Date.now();
    try {
      const result = await generateText({
        model: slot.model,
        system: opts.system,
        messages: opts.messages,
        tools: opts.tools,
        stopWhen: isStepCount(dials.maxSteps),
        prepareStep: ({ stepNumber }) => (stepNumber >= toolsStopAt(dials) ? { toolChoice: "none" as const } : undefined),
        maxRetries: 0,
        timeout: 60_000,
      });
      const backup = errors.length > 0;
      await recordUsage({ label: slot.label, billing: slot.billing, account: slot.account, route, job: "chat", inputTokens: result.totalUsage.inputTokens, outputTokens: result.totalUsage.outputTokens, inChars: charsIn(opts), outChars: result.text.length, ms: Date.now() - t0, outcome: backup ? "backup" : "ok" }, opts.usage);
      const label = memberLabel(opts.choice, await presetLabels());
      return { text: result.text, steps: result.steps, model: `${slot.label} · ${route}`, modelLabel: backup ? `${label} · ${BACKUP_BADGE}` : label };
    } catch (e) {
      failedProvider = kind;
      errors.push(`${slot.label}: ${(e as Error).message.slice(0, ERROR_CHARS)}`);
      await recordUsage({ label: slot.label, billing: slot.billing, account: slot.account, route, job: "chat", ms: Date.now() - t0, outcome: "failed" }, opts.usage);
    }
  }
  throw new NoModelAvailable(errors.join(" | "));
}
