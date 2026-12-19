import "server-only";
import { call } from "./call";

// My Catch me up choice, or the chat's No AI mark (horsegpt.dm_ai_prefs_set, dm_no_ai_set). The database checks who may.
export function aiChatTool(tool: "summaries" | "no_ai", on: boolean, thread: string | null = null) {
  if (tool === "summaries") return call<null>("dm_ai_prefs_set", { p_summaries_on: on });
  return call<null>("dm_no_ai_set", { p_thread: thread, p_on: on });
}
