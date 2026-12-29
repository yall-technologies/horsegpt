// LLMProviderPort: the one shape every AI vendor adapter fills. domain/, actions/ and components/ never import a
// vendor SDK; they call @core/ai, which picks an adapter here.
import type { embedMany, generateText } from "ai";
import type { Capabilities } from "./capabilities";

export type ProviderKind = "openai-compat" | "ollama" | "anthropic" | "gemini" | "custom";
// Who pays for a call. Only HorseGPT today; outside AI sellers come later through the marketplace (Kinnon, Dec 19).
export type BillingSource = "platform";
export type ChatModel = Parameters<typeof generateText>[0]["model"];

export type EmbeddingModel = Parameters<typeof embedMany>[0]["model"];

export type ProviderConfig = {
  readonly kind: ProviderKind;
  readonly apiKey: string;
  /** Needed for openai-compat and custom; the other kinds have a fixed official address. */
  readonly baseUrl?: string;
  readonly label?: string;
  readonly billing: BillingSource;
};

export type LLMProviderPort = {
  readonly kind: ProviderKind;
  readonly label: string;
  readonly billing: BillingSource;
  /** Words and pictures: POST {address}/chat/completions. */
  chatModel(name: string): ChatModel;
  /** Text to numbers: POST {address}/embeddings. */
  embeddingModel(name: string): EmbeddingModel;
};

export type ModelSpec = { readonly name: string; readonly caps: Capabilities };
