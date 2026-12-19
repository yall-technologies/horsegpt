import "server-only";
import { generateText, isStepCount } from "ai";
import { memberLabel } from "./model-route";
import { presetLabels } from "./pool/presets";
import { recordUsage } from "./usage";
import { NoModelAvailable, charsIn, slots } from "./models";
import { routeOf, toolsStopAt, type AnswerOpts } from "./answer-opts";
import { liveDials } from "./live-dials";

export async function answer(opts: AnswerOpts) {
  const errors: string[] = [];
  const dials = await liveDials();
  const route = routeOf(opts, dials);
  for (const slot of await slots(route)) {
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
      await recordUsage({ label: slot.label, billing: slot.billing, account: slot.account, route, job: "chat", inputTokens: result.totalUsage.inputTokens, outputTokens: result.totalUsage.outputTokens, inChars: charsIn(opts), outChars: result.text.length, ms: Date.now() - t0, outcome: errors.length ? "backup" : "ok" }, opts.usage);
      return { text: result.text, steps: result.steps, model: `${slot.label} · ${route}`, modelLabel: memberLabel(opts.choice, await presetLabels()) };
    } catch (e) {
      errors.push(`${slot.label}: ${(e as Error).message.slice(0, 200)}`);
      await recordUsage({ label: slot.label, billing: slot.billing, account: slot.account, route, job: "chat", ms: Date.now() - t0, outcome: "failed" }, opts.usage);
    }
  }
  throw new NoModelAvailable(errors.join(" | "));
}
