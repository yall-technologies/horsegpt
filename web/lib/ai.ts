import "server-only";
import { generateText, streamText, isStepCount, type ToolSet, type ModelMessage } from "ai";
import { z } from "zod";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

// Smart model routing on Ollama Cloud (Kinnon, 2026-12-16: "use Ollama, not Vercel AI"; "smart routing").
//   fast  = quick model for small talk and short simple asks         (OLLAMA_MODEL_FAST)
//   tools = strong tool-calling model for lookups and web search      (OLLAMA_MODEL_TOOLS, the default route)
//   deep  = strongest model for research, comparisons and plans      (OLLAMA_MODEL_DEEP; also the "HorseGPT Deep" pick)
//   vision = model that reads photos and papers                      (OLLAMA_MODEL_VISION)
// Each route falls through: its model on OLLAMA_API_KEY, then on OLLAMA_API_KEY_BACKUP, then the other strong
// models, at most MAX_SLOTS tries per answer. With no Ollama key set there is no model: NoModelAvailable.
// (The Vercel AI Gateway is not used for answers: its free tier refuses calls.)
// Change models with environment settings only; no code change needed. Model names: https://ollama.com/api/tags
type Slot = { label: string; model: Parameters<typeof generateText>[0]["model"] };
import { pickRoute, memberLabel, type ModelChoice, type Route } from "@/lib/model-route";
import { recordUsage, type UsageCtx } from "@/lib/ai-usage";
import { parseJsonObject } from "@/lib/fact-terms";
export { pickRoute, type ModelChoice, type Route };
export type { UsageCtx };

const MODELS: Record<Route, () => string> = {
  fast: () => process.env.OLLAMA_MODEL_FAST || "deepseek-v4.1-flash",
  tools: () => process.env.OLLAMA_MODEL_TOOLS || process.env.OLLAMA_MODEL || "glm-5.4",
  deep: () => process.env.OLLAMA_MODEL_DEEP || "kimi-k3.1-pro",
  vision: () => process.env.OLLAMA_MODEL_VISION || "gemma4:31b",
};
const ORDER: Record<Route, Route[]> = {
  fast: ["fast", "tools", "deep"],
  tools: ["tools", "fast", "deep"],
  deep: ["deep", "tools", "fast"],
  vision: ["vision", "tools", "deep"],
};
const MAX_SLOTS = 3;
const FIRST_CHUNK_MS = 12_000;

function ollamaKeys() {
  return [process.env.OLLAMA_API_KEY, process.env.OLLAMA_API_KEY_BACKUP].filter((k): k is string => Boolean(k));
}

export function deepAvailable() {
  return ollamaKeys().length > 0;
}

// What the admin page shows: the real route -> model chain from the same functions answers use. Never key values.
export function describeRouting() {
  const keys = { main: Boolean(process.env.OLLAMA_API_KEY), backup: Boolean(process.env.OLLAMA_API_KEY_BACKUP) };
  const routes = (Object.keys(ORDER) as Route[]).map((r) => ({
    route: r, model: MODELS[r](), tries: slotNames(r),
  }));
  return { keys, routes, baseUrl: process.env.OLLAMA_BASE_URL || "https://ollama.com/v1", maxSlots: MAX_SLOTS, firstChunkMs: FIRST_CHUNK_MS };
}

function slotNames(route: Route): string[] {
  const names: string[] = [];
  for (const r of ORDER[route]) { const n = MODELS[r](); if (!names.includes(n)) names.push(n); }
  return names;
}

function slots(route: Route): Slot[] {
  const keys = ollamaKeys();
  if (keys.length === 0) throw new NoModelAvailable("No Ollama key is set (OLLAMA_API_KEY). Add it in the app's environment settings.");
  const base = process.env.OLLAMA_BASE_URL || "https://ollama.com/v1";
  const providers = keys.map((apiKey, i) => createOpenAICompatible({ name: i === 0 ? "ollama" : "ollama-backup", baseURL: base, apiKey }));
  const out: Slot[] = [];
  for (const name of slotNames(route)) {
    providers.forEach((p, i) => out.push({ label: `ollama/${name}${i ? " (backup key)" : ""}`, model: p.chatModel(name) }));
  }
  return out.slice(0, MAX_SLOTS);
}

export class NoModelAvailable extends Error {}

const charsIn = (o: { system?: string; messages?: ModelMessage[]; prompt?: string }) => (o.system?.length ?? 0) + (o.prompt?.length ?? 0) + JSON.stringify(o.messages ?? []).length;

type AnswerOpts = { system: string; messages: ModelMessage[]; tools: ToolSet; choice?: ModelChoice; route?: Route; usage?: UsageCtx };

function routeOf(opts: AnswerOpts): Route {
  if (opts.route) return opts.route;
  const last = [...opts.messages].reverse().find((m) => m.role === "user");
  return pickRoute(typeof last?.content === "string" ? last.content : "", opts.choice);
}

export async function answer(opts: AnswerOpts) {
  const errors: string[] = [];
  const route = routeOf(opts);
  for (const slot of slots(route)) {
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
      await recordUsage({ label: slot.label, route, job: "chat", inputTokens: result.totalUsage.inputTokens, outputTokens: result.totalUsage.outputTokens, inChars: charsIn(opts), outChars: result.text.length, ms: Date.now() - t0, outcome: errors.length ? "backup" : "ok" }, opts.usage);
      return { text: result.text, steps: result.steps, model: `${slot.label} · ${route}`, modelLabel: memberLabel(opts.choice) };
    } catch (e) {
      errors.push(`${slot.label}: ${(e as Error).message.slice(0, 200)}`);
      await recordUsage({ label: slot.label, route, job: "chat", ms: Date.now() - t0, outcome: "failed" }, opts.usage);
    }
  }
  throw new NoModelAvailable(errors.join(" | "));
}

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
  for (const slot of slots(route)) {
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
      await recordUsage({ label: slot.label, route, job: "chat", ...(await used(result)), inChars: charsIn(opts), outChars: outLen, ms: Date.now() - t0, outcome: errors.length ? "backup" : "ok" }, opts.usage);
      yield { type: "done", model: `${slot.label} · ${route}`, modelLabel: memberLabel(opts.choice) };
      return;
    } catch (e) {
      const stopped = opts.signal.aborted;
      await recordUsage({ label: slot.label, route, job: "chat", ...(result ? await used(result) : {}), inChars: charsIn(opts), outChars: outLen, ms: Date.now() - t0, outcome: stopped ? "stopped" : "failed" }, opts.usage);
      if (stopped || wrote) throw e;
      errors.push(`${slot.label}: ${(e as Error).message.slice(0, 200)}`);
      console.error("model failed, trying next", slot.label, (e as Error).message.slice(0, 200));
    }
  }
  throw new NoModelAvailable(errors.join(" | "));
}

// Fills a schema from one message (text, a photo or a PDF), starting with the vision model.
// Used by smart uploads to read papers. Ollama ignores JSON schemas, so (like extractJson) the shape goes in the
// instructions and the reply is parsed and checked here. A model that can't read the input is skipped.
export async function readStructured<T extends z.ZodType>(opts: { system: string; messages: ModelMessage[]; schema: T; choice?: ModelChoice; usage?: UsageCtx; repair?: (raw: unknown) => unknown }) {
  const errors: string[] = [];
  const shape = JSON.stringify(z.toJSONSchema(opts.schema));
  const system = `${opts.system}\nReply with ONLY one JSON object, no other words, that matches this JSON schema:\n${shape}`;
  for (const slot of slots("vision")) {
    const t0 = Date.now();
    try {
      const result = await generateText({ model: slot.model, system, messages: opts.messages, maxRetries: 0, timeout: 55_000 });
      await recordUsage({ label: slot.label, route: "vision", job: "read", inputTokens: result.totalUsage.inputTokens, outputTokens: result.totalUsage.outputTokens, ms: Date.now() - t0 }, opts.usage);
      const raw = parseJsonObject(result.text);
      let checked = opts.schema.safeParse(raw);
      if (!checked.success && opts.repair && raw) checked = opts.schema.safeParse(opts.repair(raw));
      if (checked.success) return { output: checked.data as z.infer<T>, model: slot.label };
      errors.push(`${slot.label}: reply did not match the schema${raw ? ` (${checked.error.issues.slice(0, 2).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")})` : " (not JSON)"}`);
    } catch (e) {
      errors.push(`${slot.label}: ${(e as Error).message.slice(0, 200)}`);
      await recordUsage({ label: slot.label, route: "vision", job: "read", ms: Date.now() - t0, outcome: "failed" }, opts.usage);
    }
  }
  throw new NoModelAvailable(errors.join(" | "));
}

// Asks for JSON and returns the parsed object, with the quick model first (then the others). Ollama's OpenAI-style
// door ignores JSON schemas, so the shape goes in the instructions and the reply is parsed here. Used by the horse
// wiki to pull facts out of web pages after an answer. A reply that is not JSON moves on to the next model.
export async function extractJson(opts: { system: string; prompt: string; route?: Route; parse: (text: string) => unknown | null; usage?: UsageCtx }) {
  const errors: string[] = [];
  const route = opts.route ?? "fast";
  for (const slot of slots(route)) {
    const t0 = Date.now();
    try {
      const result = await generateText({ model: slot.model, system: opts.system, prompt: opts.prompt, maxRetries: 0, timeout: 60_000 });
      await recordUsage({ label: slot.label, route, job: "extract", inputTokens: result.totalUsage.inputTokens, outputTokens: result.totalUsage.outputTokens, inChars: charsIn(opts), outChars: result.text.length, ms: Date.now() - t0 }, opts.usage);
      const out = opts.parse(result.text);
      if (out !== null) return { output: out, model: slot.label };
      errors.push(`${slot.label}: reply was not JSON`);
    } catch (e) {
      errors.push(`${slot.label}: ${(e as Error).message.slice(0, 200)}`);
      await recordUsage({ label: slot.label, route, job: "extract", ms: Date.now() - t0, outcome: "failed" }, opts.usage);
    }
  }
  throw new NoModelAvailable(errors.join(" | "));
}
