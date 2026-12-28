// "Platform default" account: the Ollama keys the server environment already carries (OLLAMA_API_KEY, then
// OLLAMA_API_KEY_BACKUP). Used ONLY when the admin pool has no usable account, so chat keeps working until an admin
// adds accounts. Pure on purpose (the caller passes the environment) so it is unit tested; its one caller,
// pool/slots.ts, is server-only, and nothing here is ever sent to a member.
// Model names are the Admin settings fallback_model_*. A test machine may name its own model with OLLAMA_MODEL_*; the live
// site sets none of those.
export type Env = Readonly<Record<string, string | undefined>>;
export type FallbackRoute = "fast" | "tools" | "deep" | "vision";
export type FallbackModels = Readonly<Record<FallbackRoute, string>>;
export type FallbackPick = { readonly model: string; readonly apiKey: string; readonly keyIndex: number };

const ORDER: Record<FallbackRoute, readonly FallbackRoute[]> = {
  fast: ["fast", "tools", "deep"],
  tools: ["tools", "fast", "deep"],
  deep: ["deep", "tools", "fast"],
  vision: ["vision", "tools", "deep"],
};
const TEST_NAMES: Record<FallbackRoute, (e: Env) => string | undefined> = {
  fast: (e) => e.OLLAMA_MODEL_FAST,
  tools: (e) => e.OLLAMA_MODEL_TOOLS || e.OLLAMA_MODEL,
  deep: (e) => e.OLLAMA_MODEL_DEEP,
  vision: (e) => e.OLLAMA_MODEL_VISION,
};

export const platformKeys = (env: Env): string[] =>
  [env.OLLAMA_API_KEY, env.OLLAMA_API_KEY_BACKUP].filter((k): k is string => Boolean(k));

export type PlatformKey = { readonly apiKey: string; readonly keyIndex: number };

/** The platform keys, starting with the one Admin picked (setting ai_platform_first_key: 1 = main, 2 = backup). */
export function orderedKeys(env: Env, first = 1): PlatformKey[] {
  const keys = platformKeys(env).map((apiKey, keyIndex) => ({ apiKey, keyIndex }));
  return [...keys.filter((k) => k.keyIndex + 1 === first), ...keys.filter((k) => k.keyIndex + 1 !== first)];
}

/** Models to try for a route, best first: each model on every key, in the order of the keys. At most maxTries. */
export function platformPicks(route: FallbackRoute, env: Env, models: FallbackModels, maxTries: number, firstKey = 1): FallbackPick[] {
  const names = [...new Set(ORDER[route].map((r) => TEST_NAMES[r](env) || models[r]).filter(Boolean))];
  return names.flatMap((model) => orderedKeys(env, firstKey).map((k) => ({ model, ...k }))).slice(0, maxTries);
}
