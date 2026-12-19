import "server-only";
import type { CallKind } from "../domain/call";
import { call } from "./call";

// Start (or join the live call in this chat), join, leave, decline, or raise a hand (horsegpt.call_start, call_join,
// call_leave, call_decline, call_hand). The database checks the private-message rule and the chat's membership.
export function callTool(tool: "start" | "join" | "leave" | "decline" | "hand_up" | "hand_down", id: string, kind: CallKind = "voice") {
  if (tool === "start") return call<string>("call_start", { p_thread: id, p_kind: kind });
  if (tool === "join") return call<string>("call_join", { p_call: id });
  if (tool === "leave") return call<null>("call_leave", { p_call: id });
  if (tool === "decline") return call<null>("call_decline", { p_call: id });
  return call<null>("call_hand", { p_call: id, p_up: tool === "hand_up" });
}
