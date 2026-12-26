import "server-only";
import { SOURCE_RULE } from "../domain/source-numbers";
import { livePrompt } from "@core/ai/prompts";
import { AGENT_ACTIONS } from "../config/agent-actions";
import { NEVER } from "../domain/agent-policy";
import { notesForPrompt } from "./notes-for-prompt";

// The chat's instructions come from horsegpt.prompts (chat.system, chat.shortcuts, chat.agent, chat.lang_es).
// Code fills only what code owns: today's date, the names of the actions Admin has on, and the things the AI can't do. Last come the member's own notes.
export async function systemPrompt(lang: "en" | "es" = "en", off: ReadonlySet<string> = new Set()) {
  const today = new Date().toISOString().slice(0, "YYYY-MM-DD".length);
  const [shortcuts, agent, es, notes] = await Promise.all([
    livePrompt("chat.shortcuts"),
    livePrompt("chat.agent", { agent_actions: Object.keys(AGENT_ACTIONS).filter((key) => !off.has(key)).join(", "), never: NEVER.join("; ") }),
    lang === "es" ? livePrompt("chat.lang_es") : Promise.resolve(""),
    notesForPrompt(),
  ]);
  const main = await livePrompt("chat.system", { today, shortcuts });
  return main + (es ? `\n${es}` : "") + `\n${agent}` + SOURCE_RULE + notes;
}
