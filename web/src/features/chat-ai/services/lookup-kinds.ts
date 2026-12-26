import "server-only";
import type { ToolSet } from "@core/ai/sdk-types";
import { liveText } from "@core/policy/live";
import { AGENT_ACTIONS } from "../config/agent-actions";

const names = (setting: string) => setting.split(",").map((name) => name.trim()).filter(Boolean);

/** What the answer may take for granted about its lookups: whose "nothing found" counts, and which only read. Admin sets both lists. */
export async function lookupKinds(tools: ToolSet) {
  const [own, buttons] = await Promise.all([liveText("chat_own_lookups"), liveText("chat_button_lookups")]);
  const notReading = new Set([...names(buttons), ...Object.keys(AGENT_ACTIONS)]);
  return { ownListings: names(own), onlyRead: Object.keys(tools).filter((name) => !notReading.has(name)) };
}
