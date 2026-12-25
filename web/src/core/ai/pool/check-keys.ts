import "server-only";
import { platformPicks, type FallbackRoute } from "./platform-default";
import { askOk } from "./ask-ok";
import type { KeyCheck } from "./key-check";

const ROUTES: readonly FallbackRoute[] = ["fast", "tools", "deep", "vision"];
const KEYS_PER_MODEL = 2;

// Asks each platform model one tiny question on the main key and on the backup key, all at once.
// Staff test sites only (see app/api/health/keys). Uses the same picks as chat, so it checks what chat would call.
export async function checkPlatformKeys(env = process.env): Promise<KeyCheck[]> {
  const picks = ROUTES.flatMap((route) => platformPicks(route, env, KEYS_PER_MODEL));
  return Promise.all(picks.map(async (pick): Promise<KeyCheck> => ({
    key: pick.apiKey === env.OLLAMA_API_KEY ? "main" : "backup", model: pick.model,
    result: await askOk({ apiKey: pick.apiKey, baseUrl: env.OLLAMA_BASE_URL, model: pick.model }),
  })));
}
