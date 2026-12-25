import "server-only";
import { tagUntrustedData } from "@core/ai";
import type { ModelMessage, ToolSet } from "@core/ai/sdk-types";

const LONGEST_SEARCH = 200;
const QUESTIONS_READ = 2; // a follow-up such as "and his dam?" needs the question before it
type Run = (args: unknown, options: unknown) => unknown;

/** Looks the member's question up in the saved facts and on the web, through the same guarded tools the AI has. */
export async function lookUpFor(messages: readonly ModelMessage[], tools: ToolSet): Promise<string> {
  const asked = messages.filter((m) => m.role === "user" && typeof m.content === "string").slice(-QUESTIONS_READ).reverse().map((m) => (m.content as string).slice(0, LONGEST_SEARCH));
  if (!asked.length) return "";
  const run = async (name: string, args: unknown) => (tools[name] as { execute?: Run } | undefined)?.execute?.(args, { toolCallId: `software-${name}`, messages: [] });
  const found = await Promise.allSettled([run("saved_facts", { about: asked[0] }), run("web_search", { queries: asked })]);
  const kept = found.flatMap((f) => (f.status === "fulfilled" && f.value ? [JSON.stringify(f.value)] : [])).filter((text) => /"source":\s*\d/.test(text));
  return kept.map((text) => tagUntrustedData(text, "HorseGPT lookup", "rag")).join("\n");
}
