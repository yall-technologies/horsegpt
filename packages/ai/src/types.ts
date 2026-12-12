// The one door for every AI call in HorseGPT. No code outside packages/ai talks to a model
// provider directly. Models are settings, not code (docs/decisions/0002-any-model-ai-layer.md).

export type ChatRole = 'system' | 'user' | 'assistant';

export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ChatRequest {
  messages: ChatMessage[];
  maxTokens?: number;
  temperature?: number;
  /** Ask the model for a JSON object. Providers that support a JSON mode get it; others get an instruction. */
  json?: boolean;
}

/** What a provider returns before the gateway adds cost and timing. */
export interface ProviderReply {
  text: string;
  inputTokens: number;
  outputTokens: number;
}

export interface Provider {
  /** Short name used in settings, for example "openrouter", "ollama", "anthropic". */
  name: string;
  chat(model: string, request: ChatRequest, signal?: AbortSignal): Promise<ProviderReply>;
}

/** The jobs HorseGPT gives a model. Each job gets its own model list in settings. */
export type Task = 'answer' | 'grade' | 'council' | 'cheap';

export interface ModelChoice {
  provider: string;
  model: string;
}

/** US dollars per one million tokens. A price of 0 means free or flat-rate (for example local Ollama). */
export interface ModelPrice {
  inputPerMillion: number;
  outputPerMillion: number;
}

export interface ChatResult extends ProviderReply {
  provider: string;
  model: string;
  costUsd: number;
  latencyMs: number;
  /** How many providers were tried before this one answered (0 = first choice answered). */
  fallbacks: number;
}

export interface UsageRecord {
  at: string;
  task: Task;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  latencyMs: number;
  ok: boolean;
  error?: string;
}

/** Where spending is remembered, so the monthly cap holds across restarts. */
export interface UsageStore {
  monthToDateUsd(now: Date): Promise<number>;
  record(entry: UsageRecord): Promise<void>;
}
