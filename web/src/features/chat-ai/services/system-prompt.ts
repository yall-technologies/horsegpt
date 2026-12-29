import "server-only";
import { SOURCE_RULE } from "../domain/source-numbers";
import { livePrompt } from "@core/ai/prompts";
import { AGENT_ACTIONS, STARTS_OFF } from "../config/agent-actions";
import { NEVER } from "../domain/agent-policy";
import { switchedOffNames } from "../domain/tool-scope";

// The chat's instructions come from horsegpt.prompts (chat.system, chat.shortcuts, chat.agent, chat.lang_es).
// Code fills only what code owns: today's date, the names of the actions Admin has on, and the things the AI can't do.
export async function systemPrompt(lang: "en" | "es" = "en", off: ReadonlySet<string> = switchedOffNames([], STARTS_OFF)) {
  const today = new Date().toISOString().slice(0, "YYYY-MM-DD".length);
  const [shortcuts, agent, es] = await Promise.all([
    livePrompt("chat.shortcuts"),
    livePrompt("chat.agent", { agent_actions: Object.keys(AGENT_ACTIONS).filter((key) => !off.has(key)).join(", "), never: NEVER.join("; ") }),
    lang === "es" ? livePrompt("chat.lang_es") : Promise.resolve(""),
  ]);
  const main = await livePrompt("chat.system", { today, shortcuts });
  return main + (es ? `\n${es}` : "") + `\n${agent}` + SOURCE_RULE;
}
