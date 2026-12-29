import "server-only";
import { SOURCE_RULE } from "../domain/source-numbers";
import { livePrompt } from "@core/ai/prompts";
import { AGENT_ACTIONS, STARTS_OFF } from "../config/agent-actions";
import { NEVER } from "../domain/agent-policy";
import { switchedOffNames } from "../domain/tool-scope";
import { notesForPrompt } from "./notes-for-prompt";

/** For an answer that has no actions to run, so the AI never says it saved something. */
const NO_ACTIONS = "You can't add, save, change, send, book or enter anything in this answer: you have no tool for it. Never say or hint that you did. If the member wants something done, tell them to ask for it in one short line, like \"Log a trim for Star today\".";
/** For when every action waits for a tap, also the ones the instructions say save right away. */
const ALL_WAIT = "\nRight now every action, private records too, only makes a Confirm card. Nothing is saved until the member taps Confirm on it. Never say that something is saved, added, logged or done.";

// The chat's instructions come from horsegpt.prompts (chat.system, chat.shortcuts, chat.agent, chat.lang_es).
// Code fills only what code owns: today's date, the names of the actions Admin has on, and the things the AI can't do. Last come the member's own notes.
export async function systemPrompt(lang: "en" | "es" = "en", allWait = false, off: ReadonlySet<string> = switchedOffNames([], STARTS_OFF)) {
  const today = new Date().toISOString().slice(0, "YYYY-MM-DD".length);
  const doing = Object.keys(AGENT_ACTIONS).filter((key) => !off.has(key));
  const [shortcuts, agent, es, notes] = await Promise.all([
    livePrompt("chat.shortcuts"),
    doing.length ? livePrompt("chat.agent", { agent_actions: doing.join(", "), never: NEVER.join("; ") }) : Promise.resolve(NO_ACTIONS),
    lang === "es" ? livePrompt("chat.lang_es") : Promise.resolve(""),
    notesForPrompt(),
  ]);
  const main = await livePrompt("chat.system", { today, shortcuts });
  return main + (es ? `\n${es}` : "") + `\n${agent}` + (allWait && doing.length ? ALL_WAIT : "") + SOURCE_RULE + notes;
}
