import "server-only";
import { call } from "./call";

// A tap on a poll or checklist (horsegpt.dm_poll_vote, dm_poll_close, dm_checklist_tick, dm_checklist_add).
export function objectTool(tool: "vote" | "close" | "tick" | "untick" | "add", id: string, extra: { options?: string[]; label?: string } = {}) {
  if (tool === "vote") return call<null>("dm_poll_vote", { p_message: id, p_options: extra.options ?? [] });
  if (tool === "close") return call<null>("dm_poll_close", { p_message: id });
  if (tool === "add") return call<string>("dm_checklist_add", { p_message: id, p_label: extra.label ?? "" });
  return call<null>("dm_checklist_tick", { p_item: id, p_done: tool === "tick" });
}
