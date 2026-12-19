// Fixed official OpenAI-compatible addresses per vendor (security invariant: platform calls go only here).
// Anthropic: docs.claude.com/en/api/openai-sdk  Gemini: ai.google.dev/gemini-api/docs/openai
import type { ProviderKind } from "./types";

export const OFFICIAL_URLS: Partial<Record<ProviderKind, string>> = {
  ollama: "https://ollama.com/v1",
  anthropic: "https://api.anthropic.com/v1/",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai/",
};
