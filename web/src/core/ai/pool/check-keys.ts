import "server-only";
import { generateText } from "ai";
import { makeProvider } from "../port";
import { platformPicks, type FallbackRoute } from "./platform-default";
import { readLiveFlag } from "@core/policy/live-flag";
import { builtinModels } from "./builtin-models";
import { keyVerdict, type KeyCheck } from "./key-check";

const ROUTES: readonly FallbackRoute[] = ["fast", "tools", "deep", "vision"];
const KEYS_PER_MODEL = 2;
const ASK_MS = 20_000;

// Asks each platform model one tiny question on the main key and on the backup key, all at once.
// Asks nothing while the Cloud AI switch is off. Staff test sites only (see app/api/health/keys). Uses the same picks as chat, so it checks what chat would call.
export async function checkPlatformKeys(env = process.env): Promise<KeyCheck[]> {
  if (!(await readLiveFlag("cloud_ai"))) return [];
  const models = await builtinModels();
  const picks = ROUTES.flatMap((route) => platformPicks(route, models, env, KEYS_PER_MODEL));
  return Promise.all(picks.map(async (pick): Promise<KeyCheck> => {
    const seat = { key: pick.apiKey === env.OLLAMA_API_KEY ? "main" as const : "backup" as const, model: pick.model };
    try {
      const provider = await makeProvider({ kind: "ollama", apiKey: pick.apiKey, baseUrl: env.OLLAMA_BASE_URL, label: "Key check", billing: "platform" });
      await generateText({ model: provider.chatModel(pick.model), prompt: "Reply with the word ok.", maxRetries: 0, abortSignal: AbortSignal.timeout(ASK_MS) });
      return { ...seat, result: "ok" };
    } catch (e) {
      return { ...seat, result: keyVerdict(e) };
    }
  }));
}
