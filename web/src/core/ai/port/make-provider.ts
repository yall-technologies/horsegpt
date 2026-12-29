// Builds an LLMProviderPort from a config. Every kind speaks the OpenAI-compatible protocol, so one lean SDK
// covers all five; a kind can swap to its native SDK here without any caller changing.
// custom and openai-compat with an admin-given address pass the SSRF check first (the one dev-only exception is
// core/net/dev-mock-endpoint.ts, for the pretend-server click-through tests).
import "server-only";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import { checkEndpoint, isDevMockEndpoint } from "@core/net";
import { OFFICIAL_URLS } from "./official-urls";
import type { LLMProviderPort, ProviderConfig } from "./types";

// A redirect could carry the key to another host, so any redirect is an error.
const noRedirectFetch: typeof fetch = (input, init) => fetch(input, { ...init, redirect: "error" });

export class ProviderRefused extends Error {}

async function baseUrlFor(cfg: ProviderConfig): Promise<string> {
  const official = OFFICIAL_URLS[cfg.kind];
  const wanted = cfg.baseUrl?.trim() || official;
  if (!wanted) throw new ProviderRefused(`${cfg.kind} needs an address`);
  if (cfg.billing === "platform" && wanted === official) return wanted;
  if (isDevMockEndpoint(wanted)) return wanted; // pretend-server tests only; never in a production build
  const checked = await checkEndpoint(wanted);
  if (!checked.ok) throw new ProviderRefused(checked.reason);
  return checked.url.toString();
}

export async function makeProvider(cfg: ProviderConfig): Promise<LLMProviderPort> {
  const baseURL = await baseUrlFor(cfg);
  const label = cfg.label ?? cfg.kind;
  const sdk = createOpenAICompatible({ name: label, baseURL, apiKey: cfg.apiKey, fetch: noRedirectFetch });
  return { kind: cfg.kind, label, billing: cfg.billing, chatModel: (name) => sdk.chatModel(name), embeddingModel: (name) => sdk.embeddingModel(name) };
}
