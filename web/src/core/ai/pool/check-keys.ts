import "server-only";
import { generateText } from "ai";
import { makeProvider } from "../port";
import { platformPicks, type FallbackRoute } from "./platform-default";
import { serviceDown } from "../service-down";
import { keyVerdict, type KeyCheck } from "./key-check";

const ROUTES: readonly FallbackRoute[] = ["fast", "tools", "deep", "vision"];
const KEYS_PER_MODEL = 2;
const ASK_MS = 20_000;

// Asks each platform model one tiny question on the main key and on the backup key, all at once.
// Staff test sites only (see app/api/health/keys). Uses the same picks as chat, so it checks what chat would call.
export async function checkPlatformKeys(env = process.env): Promise<KeyCheck[]> {
  const picks = ROUTES.flatMap((route) => platformPicks(route, env, KEYS_PER_MODEL));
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

/** Test branch only: the code and short words each vision try gets back for a photo, with no key in the answer. */
export async function visionCodes(data: Uint8Array, env = process.env) {
  return Promise.all(platformPicks("vision", env, Infinity).map(async (pick) => {
    const seat = { key: pick.apiKey === env.OLLAMA_API_KEY ? "main" : "backup", model: pick.model }, t0 = Date.now();
    try {
      const provider = await makeProvider({ kind: "ollama", apiKey: pick.apiKey, baseUrl: env.OLLAMA_BASE_URL, label: "Key check", billing: "platform" });
      await generateText({ model: provider.chatModel(pick.model), maxRetries: 0, timeout: 55_000, messages: [{ role: "user", content: [{ type: "text", text: "Read this Coggins test." }, { type: "file", data, mediaType: "image/jpeg" }] }] });
      return { ...seat, status: 200, ms: Date.now() - t0 };
    } catch (e) {
      return { ...seat, status: (e as { statusCode?: number }).statusCode ?? null, name: (e as Error).name, words: (e as Error).message.slice(0, 90), countsAsDown: serviceDown(e), ms: Date.now() - t0 };
    }
  }));
}
