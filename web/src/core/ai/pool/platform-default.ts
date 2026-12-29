// The built-in cloud accounts: the Ollama keys the server environment already carries (OLLAMA_API_KEY, then
// OLLAMA_API_KEY_BACKUP). Used ONLY when Admin allows cloud AI for the job and has no usable cloud account. Pure on
// purpose (the caller passes the environment and the model names) so it is unit tested; its callers are server-only.
// Model names are Admin settings (ai_builtin_model_*).
export type Env = Readonly<Record<string, string | undefined>>;
export type FallbackRoute = "fast" | "tools" | "deep" | "vision";
export type FallbackPick = { readonly model: string; readonly apiKey: string; readonly keyIndex: number };

const ORDER: Record<FallbackRoute, readonly FallbackRoute[]> = {
  fast: ["fast", "tools", "deep"],
  tools: ["tools", "fast", "deep"],
  deep: ["deep", "tools", "fast"],
  vision: ["vision", "tools", "deep"],
};
export type BuiltinNames = Readonly<Record<FallbackRoute, string>>;

export const platformKeys = (env: Env): string[] =>
  [env.OLLAMA_API_KEY, env.OLLAMA_API_KEY_BACKUP].filter((k): k is string => Boolean(k));

export type PlatformKey = { readonly apiKey: string; readonly keyIndex: number };

/** The platform keys, starting with the one Admin picked (setting ai_platform_first_key: 1 = main, 2 = backup). */
export function orderedKeys(env: Env, first = 1): PlatformKey[] {
  const keys = platformKeys(env).map((apiKey, keyIndex) => ({ apiKey, keyIndex }));
  return [...keys.filter((k) => k.keyIndex + 1 === first), ...keys.filter((k) => k.keyIndex + 1 !== first)];
}

/** Models to try for a route, best first: each model on every key, in the order of the keys. At most maxTries. */
export function platformPicks(route: FallbackRoute, models: BuiltinNames, env: Env, maxTries: number, firstKey = 1): FallbackPick[] {
  const names = [...new Set(ORDER[route].map((r) => models[r]).filter(Boolean))];
  return names.flatMap((model) => orderedKeys(env, firstKey).map((k) => ({ model, ...k }))).slice(0, maxTries);
}
