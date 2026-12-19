import "server-only";
import { generateText, isStepCount } from "ai";
import { memberLabel } from "./model-route";
import { recordUsage } from "./usage";
import { NoModelAvailable, charsIn, slots } from "./models";
import { fitsContext } from "./port/fits-context";
import { routeOf, type AnswerOpts } from "./answer-opts";

export async function answer(opts: AnswerOpts) {
  const errors: string[] = [];
  const route = routeOf(opts);
  if (opts.own?.maxContext && !fitsContext(charsIn(opts), { max_context: opts.own.maxContext })) {
    throw new NoModelAvailable("This conversation is longer than your own model can take.");
  }
  for (const slot of await slots(route, opts.own)) {
    const t0 = Date.now();
    try {
      const result = await generateText({
        model: slot.model,
        system: opts.system,
        messages: opts.messages,
        tools: opts.tools,
        stopWhen: isStepCount(10),
        // The last two steps may not call tools, so a long lookup always ends in a written answer.
        prepareStep: ({ stepNumber }) => (stepNumber >= 8 ? { toolChoice: "none" as const } : undefined),
        maxRetries: 0,
        timeout: 60_000,
      });
      await recordUsage({ label: slot.label, billing: slot.billing, route, job: "chat", inputTokens: result.totalUsage.inputTokens, outputTokens: result.totalUsage.outputTokens, inChars: charsIn(opts), outChars: result.text.length, ms: Date.now() - t0, outcome: errors.length ? "backup" : "ok" }, opts.usage);
      return { text: result.text, steps: result.steps, model: `${slot.label} · ${route}`, modelLabel: memberLabel(opts.choice) };
    } catch (e) {
      errors.push(`${slot.label}: ${(e as Error).message.slice(0, 200)}`);
      await recordUsage({ label: slot.label, billing: slot.billing, route, job: "chat", ms: Date.now() - t0, outcome: "failed" }, opts.usage);
    }
  }
  throw new NoModelAvailable(errors.join(" | "));
}
