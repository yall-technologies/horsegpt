// LLMProviderPort: the one shape every AI vendor adapter fills. domain/, actions/ and components/ never import a
// vendor SDK; they call @core/ai, which picks an adapter here.
import type { generateText } from "ai";
import type { Capabilities } from "./capabilities";

export type ProviderKind = "openai-compat" | "ollama" | "anthropic" | "gemini" | "byok-custom";
export type BillingSource = "platform" | "byok";
export type ChatModel = Parameters<typeof generateText>[0]["model"];

export type ProviderConfig = {
  readonly kind: ProviderKind;
  readonly apiKey: string;
  /** Needed for openai-compat and byok-custom; the other kinds have a fixed official address. */
  readonly baseUrl?: string;
  readonly label?: string;
  readonly billing: BillingSource;
};

export type LLMProviderPort = {
  readonly kind: ProviderKind;
  readonly label: string;
  readonly billing: BillingSource;
  chatModel(name: string): ChatModel;
};

export type ModelSpec = { readonly name: string; readonly caps: Capabilities };
