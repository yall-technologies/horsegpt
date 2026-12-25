import "server-only";
import { generateText } from "ai";
import { makeProvider } from "../port";
import { keyVerdict, type KeyVerdict } from "./key-check";

const ASK_MS = 20_000;

/** One tiny question to one model on one account: "ok", or why it didn't answer. */
export async function askOk(at: { apiKey: string; baseUrl?: string; model: string }): Promise<KeyVerdict> {
  try {
    const provider = await makeProvider({ kind: "ollama", apiKey: at.apiKey, baseUrl: at.baseUrl, label: "Key check", billing: "platform" });
    await generateText({ model: provider.chatModel(at.model), prompt: "Reply with the word ok.", maxRetries: 0, abortSignal: AbortSignal.timeout(ASK_MS) });
    return "ok";
  } catch (e) {
    return keyVerdict(e);
  }
}
