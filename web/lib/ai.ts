import "server-only";
import { generateText, streamText, isStepCount, gateway, Output, type ToolSet, type ModelMessage } from "ai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

// Smart model routing on Ollama Cloud (Kinnon, 2026-12-16: "use Ollama, not Vercel AI"; "smart routing").
//   fast  = quick model for small talk and short simple asks         (OLLAMA_MODEL_FAST)
//   tools = strong tool-calling model for lookups and web search      (OLLAMA_MODEL_TOOLS, the default route)
//   deep  = strongest model for research, comparisons and plans      (OLLAMA_MODEL_DEEP; also the "HorseGPT Deep" pick)
//   vision = model that reads photos and papers                      (OLLAMA_MODEL_VISION)
// Each route falls through: its model on OLLAMA_API_KEY, then on OLLAMA_API_KEY_BACKUP, then the other strong
// models. The AI Gateway model (FALLBACK_MODEL) is used only when no Ollama key is set at all.
// Change models with environment settings only; no code change needed. Model names: https://ollama.com/api/tags
type Slot = { label: string; model: Parameters<typeof generateText>[0]["model"] };
import { pickRoute, type ModelChoice, type Route } from "@/lib/model-route";
export { pickRoute, type ModelChoice, type Route };

const MODELS: Record<Route, () => string> = {
  fast: () => process.env.OLLAMA_MODEL_FAST || "deepseek-v4.1-flash",
  tools: () => process.env.OLLAMA_MODEL_TOOLS || process.env.OLLAMA_MODEL || "glm-5.4",
  deep: () => process.env.OLLAMA_MODEL_DEEP || "kimi-k3.1-pro",
  vision: () => process.env.OLLAMA_MODEL_VISION || "gemma4:31b",
};
const ORDER: Record<Route, Route[]> = {
  fast: ["fast", "tools", "deep"],
  tools: ["tools", "deep", "fast"],
  deep: ["deep", "tools", "fast"],
  vision: ["vision", "tools", "deep"],
};

function ollamaKeys() {
  return [process.env.OLLAMA_API_KEY, process.env.OLLAMA_API_KEY_BACKUP].filter((k): k is string => Boolean(k));
}

export function deepAvailable() {
  return ollamaKeys().length > 0;
}

function slots(route: Route): Slot[] {
  const keys = ollamaKeys();
  if (keys.length === 0) {
    const m = process.env.FALLBACK_MODEL || "google/gemini-2.5-flash-lite";
    return [{ label: m, model: gateway(m) }];
  }
  const base = process.env.OLLAMA_BASE_URL || "https://ollama.com/v1";
  const providers = keys.map((apiKey, i) => createOpenAICompatible({ name: i === 0 ? "ollama" : "ollama-backup", baseURL: base, apiKey }));
  const out: Slot[] = [];
  const seen = new Set<string>();
  for (const r of ORDER[route]) {
    const name = MODELS[r]();
    if (seen.has(name)) continue;
    seen.add(name);
    providers.forEach((p, i) => out.push({ label: `ollama/${name}${i ? " (backup key)" : ""}`, model: p.chatModel(name) }));
  }
  return out;
}

export class NoModelAvailable extends Error {}

type AnswerOpts = { system: string; messages: ModelMessage[]; tools: ToolSet; choice?: ModelChoice; route?: Route };

function routeOf(opts: AnswerOpts): Route {
  if (opts.route) return opts.route;
  const last = [...opts.messages].reverse().find((m) => m.role === "user");
  return pickRoute(typeof last?.content === "string" ? last.content : "", opts.choice);
}

export async function answer(opts: AnswerOpts) {
  const errors: string[] = [];
  const route = routeOf(opts);
  for (const slot of slots(route)) {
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
      return { text: result.text, steps: result.steps, model: `${slot.label} · ${route}` };
    } catch (e) {
      errors.push(`${slot.label}: ${(e as Error).message.slice(0, 200)}`);
    }
  }
  throw new NoModelAvailable(errors.join(" | "));
}

export type AnswerEvent =
  | { type: "step" } // a new model step starts: text from earlier steps was only thinking out loud
  | { type: "text"; text: string }
  | { type: "tool"; name: string }
  | { type: "tool-done"; name: string }
  | { type: "done"; model: string };

// Same as answer(), streamed piece by piece. Falls through to the next model only if the current one
// fails before it has written any answer text.
export async function* streamAnswer(opts: AnswerOpts & { signal: AbortSignal }): AsyncGenerator<AnswerEvent> {
  const errors: string[] = [];
  const route = routeOf(opts);
  for (const slot of slots(route)) {
    let wrote = false;
    const trace: string[] = [];
    try {
      const result = streamText({
        model: slot.model,
        system: opts.system,
        messages: opts.messages,
        tools: opts.tools,
        stopWhen: isStepCount(10),
        // The last two steps may not call tools, so a long lookup always ends in a written answer.
        prepareStep: ({ stepNumber }) => (stepNumber >= 8 ? { toolChoice: "none" as const } : undefined),
        maxRetries: 0,
        timeout: { totalMs: 100_000, firstChunkMs: 25_000 },
        abortSignal: opts.signal,
        onError: () => {}, // errors arrive in the stream below
      });
      for await (const part of result.fullStream) {
        if (part.type === "start-step") yield { type: "step" };
        else if (part.type === "text-delta") { if (part.text) { wrote = true; yield { type: "text", text: part.text }; } }
        else if (part.type === "tool-call") yield { type: "tool", name: part.toolName };
        else if (part.type === "tool-result") yield { type: "tool-done", name: part.toolName };
        else if (part.type === "tool-error") { trace.push(`${part.toolName}:error:${String((part.error as Error)?.message ?? part.error).slice(0, 120)}`); yield { type: "tool-done", name: part.toolName }; }
        else if (part.type === "finish-step") trace.push(`step:${part.finishReason}`);
        else if (part.type === "error") throw part.error instanceof Error ? part.error : new Error(String(part.error));
      }
      // One line per answer for the logs: how the steps ended and which tools failed. No member text.
      console.info("chat steps", slot.label, wrote ? "wrote" : "no-text", trace.join(" "));
      yield { type: "done", model: `${slot.label} · ${route}` };
      return;
    } catch (e) {
      if (opts.signal.aborted || wrote) throw e;
      errors.push(`${slot.label}: ${(e as Error).message.slice(0, 200)}`);
      console.error("model failed, trying next", slot.label, (e as Error).message.slice(0, 200));
    }
  }
  throw new NoModelAvailable(errors.join(" | "));
}

// Fills a schema from one message (text, a photo or a PDF), starting with the vision model.
// Used by smart uploads to read papers. A model that can't read the input is skipped.
export async function readStructured<T>(opts: { system: string; messages: ModelMessage[]; schema: Parameters<typeof Output.object<T>>[0]["schema"]; choice?: ModelChoice }) {
  const errors: string[] = [];
  for (const slot of slots("vision")) {
    try {
      const result = await generateText({
        model: slot.model,
        system: opts.system,
        messages: opts.messages,
        output: Output.object<T>({ schema: opts.schema, name: "file_read" }),
        maxRetries: 0,
        timeout: 55_000,
      });
      return { output: result.output as unknown, model: slot.label };
    } catch (e) {
      errors.push(`${slot.label}: ${(e as Error).message.slice(0, 200)}`);
    }
  }
  throw new NoModelAvailable(errors.join(" | "));
}

// Asks for JSON and returns the parsed object, with the quick model first (then the others). Ollama's OpenAI-style
// door ignores JSON schemas, so the shape goes in the instructions and the reply is parsed here. Used by the horse
// wiki to pull facts out of web pages after an answer. A reply that is not JSON moves on to the next model.
export async function extractJson(opts: { system: string; prompt: string; route?: Route; parse: (text: string) => unknown | null }) {
  const errors: string[] = [];
  for (const slot of slots(opts.route ?? "fast")) {
    try {
      const result = await generateText({ model: slot.model, system: opts.system, prompt: opts.prompt, maxRetries: 0, timeout: 60_000 });
      const out = opts.parse(result.text);
      if (out !== null) return { output: out, model: slot.label };
      errors.push(`${slot.label}: reply was not JSON`);
    } catch (e) {
      errors.push(`${slot.label}: ${(e as Error).message.slice(0, 200)}`);
    }
  }
  throw new NoModelAvailable(errors.join(" | "));
}
