import "server-only";
import { call } from "./call";

// Chat settings: a tag and nickname (mine, or anyone's for chat admins), the welcome note, and the invite link
// (horsegpt.dm_label_set, dm_welcome_set, dm_invite_link), and the owner hand-over (dm_owner_handover). The database
// checks who may.
export function chatAdminTool(tool: "label" | "welcome" | "owner" | "link" | "reset_link", thread: string, input: { link?: string | null; label?: string; nickname?: string; text?: string } = {}) {
  if (tool === "label") return call<null>("dm_label_set", { p_thread: thread, p_link: input.link ?? null, p_label: input.label ?? "", p_nickname: input.nickname ?? "" });
  if (tool === "owner") return call<null>("dm_owner_handover", { p_thread: thread, p_link: input.link ?? null });
  if (tool === "welcome") return call<null>("dm_welcome_set", { p_thread: thread, p_text: input.text ?? "" });
  return call<string>("dm_invite_link", { p_thread: thread, p_reset: tool === "reset_link" });
}
