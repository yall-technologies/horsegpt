import "server-only";
import type { ModelMessage } from "ai";
import { makeProvider, type BillingSource, type ChatModel, type ProviderConfig } from "./port";
import type { Route } from "./model-route";

// Smart model routing on Ollama Cloud (Kinnon, 2026-12-16: "use Ollama, not Vercel AI"; "smart routing").
//   fast  = quick model for small talk and short simple asks         (OLLAMA_MODEL_FAST)
//   tools = strong tool-calling model for lookups and web search      (OLLAMA_MODEL_TOOLS, the default route)
//   deep  = strongest model for research, comparisons and plans      (OLLAMA_MODEL_DEEP; also the "HorseGPT Deep" pick)
//   vision = model that reads photos and papers                      (OLLAMA_MODEL_VISION)
// Each route falls through: its model on OLLAMA_API_KEY, then on OLLAMA_API_KEY_BACKUP, then the other strong
// models, at most MAX_SLOTS tries per answer. With no Ollama key set there is no model: NoModelAvailable.
// Change models with environment settings only; no code change needed. Model names: https://ollama.com/api/tags
// The one place that opens a model connection; every app reaches models through @core/ai.
export type Slot = { label: string; model: ChatModel; billing: BillingSource };
/** A member's own key (BYOK): used alone, never mixed with platform keys. */
export type OwnModel = ProviderConfig & { model: string; maxContext?: number };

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
export const FIRST_CHUNK_MS = 12_000;

export class NoModelAvailable extends Error {}

export function ollamaKeys() {
  return [process.env.OLLAMA_API_KEY, process.env.OLLAMA_API_KEY_BACKUP].filter((k): k is string => Boolean(k));
}

export function deepAvailable() {
  return ollamaKeys().length > 0;
}

function slotNames(route: Route): string[] {
  const names: string[] = [];
  for (const r of ORDER[route]) { const n = MODELS[r](); if (!names.includes(n)) names.push(n); }
  return names;
}

// What the admin page shows: the real route -> model chain from the same functions answers use. Never key values.
export function describeRouting() {
  const keys = { main: Boolean(process.env.OLLAMA_API_KEY), backup: Boolean(process.env.OLLAMA_API_KEY_BACKUP) };
  const routes = (Object.keys(ORDER) as Route[]).map((r) => ({ route: r, model: MODELS[r](), tries: slotNames(r) }));
  return { keys, routes, baseUrl: process.env.OLLAMA_BASE_URL || "https://ollama.com/v1", maxSlots: MAX_SLOTS, firstChunkMs: FIRST_CHUNK_MS };
}

/** The models to try for a route, best first. A member's own key (BYOK) replaces the platform chain. */
export async function slots(route: Route, own?: OwnModel): Promise<Slot[]> {
  if (own) {
    const p = await makeProvider(own);
    return [{ label: `byok/${p.kind}/${own.model}`, model: p.chatModel(own.model), billing: "byok" }];
  }
  const keys = ollamaKeys();
  if (keys.length === 0) throw new NoModelAvailable("No Ollama key is set (OLLAMA_API_KEY). Add it in the app's environment settings.");
  const baseUrl = process.env.OLLAMA_BASE_URL || undefined;
  const providers = await Promise.all(keys.map((apiKey, i) =>
    makeProvider({ kind: "ollama", apiKey, baseUrl, label: i === 0 ? "ollama" : "ollama-backup", billing: "platform" })));
  const out: Slot[] = [];
  for (const name of slotNames(route)) {
    providers.forEach((p, i) => out.push({ label: `ollama/${name}${i ? " (backup key)" : ""}`, model: p.chatModel(name), billing: "platform" }));
  }
  return out.slice(0, MAX_SLOTS);
}

export const charsIn = (o: { system?: string; messages?: ModelMessage[]; prompt?: string }) =>
  (o.system?.length ?? 0) + (o.prompt?.length ?? 0) + JSON.stringify(o.messages ?? []).length;
