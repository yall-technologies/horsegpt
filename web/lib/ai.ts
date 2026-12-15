import "server-only";
import { generateText, isStepCount, gateway, type ToolSet, type ModelMessage } from "ai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";

// Model switcher. Models are tried in order; the next one answers when one is busy, slow or down.
// Change models with environment settings only (OLLAMA_MODEL, FALLBACK_MODEL); no code change needed.
// To move to self-hosting later, point OLLAMA_BASE_URL at your own Ollama server.
type Slot = { label: string; model: Parameters<typeof generateText>[0]["model"] };

function slots(): Slot[] {
  const out: Slot[] = [];
  const ollamaKey = process.env.OLLAMA_API_KEY;
  const ollamaModel = process.env.OLLAMA_MODEL;
  if (ollamaKey && ollamaModel) {
    const ollama = createOpenAICompatible({
      name: "ollama",
      baseURL: process.env.OLLAMA_BASE_URL || "https://ollama.com/v1",
      apiKey: ollamaKey,
    });
    out.push({ label: `ollama/${ollamaModel}`, model: ollama.chatModel(ollamaModel) });
  }
  const fallback = process.env.FALLBACK_MODEL || "google/gemini-2.5-flash-lite";
  out.push({ label: fallback, model: gateway(fallback) });
  return out;
}

export class NoModelAvailable extends Error {}

export async function answer(opts: { system: string; messages: ModelMessage[]; tools: ToolSet }) {
  const errors: string[] = [];
  for (const slot of slots()) {
    try {
      const result = await generateText({
        model: slot.model,
        system: opts.system,
        messages: opts.messages,
        tools: opts.tools,
        stopWhen: isStepCount(8),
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
