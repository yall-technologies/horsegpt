import "server-only";
import { FIRST_SOURCE } from "../domain/source-numbers";
import { livePrompt } from "@core/ai/prompts";
import { AGENT_ACTIONS } from "../config/agent-actions";
import { NEVER } from "../domain/agent-policy";

// The chat's instructions come from horsegpt.prompts (chat.system, chat.shortcuts, chat.agent, chat.lang_es, chat.source_rule, chat.parents).
// Code fills only what code owns: today's date, the action names and the things the AI can't do.
export async function systemPrompt(lang: "en" | "es" = "en") {
  const today = new Date().toISOString().slice(0, "YYYY-MM-DD".length);
  const [shortcuts, agent, es, sources, parents] = await Promise.all([
    livePrompt("chat.shortcuts"),
    livePrompt("chat.agent", { agent_actions: Object.keys(AGENT_ACTIONS).join(", "), never: NEVER.join("; ") }),
    lang === "es" ? livePrompt("chat.lang_es") : Promise.resolve(""),
    livePrompt("chat.source_rule", { first_source: String(FIRST_SOURCE) }),
    livePrompt("chat.parents"),
  ]);
  const main = await livePrompt("chat.system", { today, shortcuts });
  return main + (es ? `\n${es}` : "") + `\n${agent}` + sources + parents;
}
