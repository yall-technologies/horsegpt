import "server-only";
import { generateText, streamText, isStepCount, gateway, Output, type ToolSet, type ModelMessage } from "ai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

// Model switcher. Two choices in the chat's model picker:
//   "fast" (HorseGPT Fast, the default) = FALLBACK_MODEL through the AI gateway;
//   "deep" (HorseGPT Deep) = OLLAMA_MODEL, only when OLLAMA_API_KEY and OLLAMA_MODEL are set.
// The other model answers when the chosen one is busy, slow or down.
// Change models with environment settings only; no code change needed.
// To move to self-hosting later, point OLLAMA_BASE_URL at your own Ollama server.
type Slot = { label: string; model: Parameters<typeof generateText>[0]["model"] };
export type ModelChoice = "fast" | "deep";

const SAFETY_MODEL = "google/gemini-2.5-flash-lite";

export function deepAvailable() {
  return Boolean(process.env.OLLAMA_API_KEY && process.env.OLLAMA_MODEL);
}

function slots(choice: ModelChoice = "fast"): Slot[] {
  const fallback = process.env.FALLBACK_MODEL || "google/gemini-3.8-flash";
  const fast: Slot = { label: fallback, model: gateway(fallback) };
  // Last resort: the gateway's free-tier model, so a model the account can't use yet (no gateway credit) never
  // leaves the member without an answer.
  const safety: Slot[] = fallback === SAFETY_MODEL ? [] : [{ label: SAFETY_MODEL, model: gateway(SAFETY_MODEL) }];
  if (!deepAvailable()) return [fast, ...safety];
  const ollamaModel = process.env.OLLAMA_MODEL!;
  const ollama = createOpenAICompatible({
    name: "ollama",
    baseURL: process.env.OLLAMA_BASE_URL || "https://ollama.com/v1",
    apiKey: process.env.OLLAMA_API_KEY!,
  });
  const deep: Slot = { label: `ollama/${ollamaModel}`, model: ollama.chatModel(ollamaModel) };
  return [...(choice === "deep" ? [deep, fast] : [fast, deep]), ...safety];
}

export class NoModelAvailable extends Error {}

type AnswerOpts = { system: string; messages: ModelMessage[]; tools: ToolSet; choice?: ModelChoice };

export async function answer(opts: AnswerOpts) {
  const errors: string[] = [];
  for (const slot of slots(opts.choice)) {
    try {
      const result = await generateText({
        model: slot.model,
        system: opts.system,
        messages: opts.messages,
        tools: opts.tools,
        stopWhen: isStepCount(10),
        maxRetries: 0,
        timeout: 45_000,
      });
      return { text: result.text, steps: result.steps, model: slot.label };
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
  for (const slot of slots(opts.choice)) {
    let wrote = false;
    try {
      const result = streamText({
        model: slot.model,
        system: opts.system,
        messages: opts.messages,
        tools: opts.tools,
        stopWhen: isStepCount(10),
        maxRetries: 0,
        timeout: { totalMs: 55_000, firstChunkMs: 20_000 },
        abortSignal: opts.signal,
        onError: () => {}, // errors arrive in the stream below
      });
      for await (const part of result.fullStream) {
        if (part.type === "start-step") yield { type: "step" };
        else if (part.type === "text-delta") { if (part.text) { wrote = true; yield { type: "text", text: part.text }; } }
        else if (part.type === "tool-call") yield { type: "tool", name: part.toolName };
        else if (part.type === "tool-result") yield { type: "tool-done", name: part.toolName };
        else if (part.type === "error") throw part.error instanceof Error ? part.error : new Error(String(part.error));
      }
      yield { type: "done", model: slot.label };
      return;
    } catch (e) {
      if (opts.signal.aborted || wrote) throw e;
      errors.push(`${slot.label}: ${(e as Error).message.slice(0, 200)}`);
    }
  }
  throw new NoModelAvailable(errors.join(" | "));
}

// Fills a schema from one message (text, a photo or a PDF), trying each model in the same order as chat.
// Used by smart uploads to read papers. Photos need a model that takes pictures; one that can't is skipped.
export async function readStructured<T>(opts: { system: string; messages: ModelMessage[]; schema: Parameters<typeof Output.object<T>>[0]["schema"]; choice?: ModelChoice }) {
  const errors: string[] = [];
  for (const slot of slots(opts.choice)) {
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
