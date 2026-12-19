import "server-only";
import { call } from "./call";
import type { Attachment } from "../domain/attachment";

// The protection pieces (BarnLine BL-32): set a chat's timer, turn tighter protection on or off, start a sealed chat,
// add or retire a device key, send a sealed box, send or open View once. Every rule is checked by the database.
type In = { thread?: string; hours?: number | null; on?: boolean; user?: string; jwk?: unknown; label?: string; key?: string;
  box?: string; clientId?: string | null; files?: Attachment[]; message?: string };
type Tool = "timer" | "tight" | "sealed_open" | "key_add" | "key_revoke" | "sealed_send" | "view_once_send" | "view_once_open";

export function protectTool(tool: Tool, i: In) {
  switch (tool) {
    case "timer": return call<null>("dm_disappear_set", { p_thread: i.thread, p_hours: i.hours ?? null });
    case "tight": return call<null>("dm_protection_set", { p_on: Boolean(i.on) });
    case "sealed_open": return call<string>("dm_sealed_open", { p_user: i.user });
    case "key_add": return call<string>("sealed_key_add", { p_jwk: i.jwk, p_label: i.label ?? null });
    case "key_revoke": return call<null>("sealed_key_revoke", { p_id: i.key });
    case "sealed_send": return call<string>("dm_sealed_send", { p_thread: i.thread, p_box: i.box, p_client_id: i.clientId ?? null });
    case "view_once_send": return call<string>("dm_send_view_once", { p_thread: i.thread, p_pieces: i.files, p_client_id: i.clientId ?? null });
    default: return call<Attachment[]>("dm_view_once_open", { p_message: i.message });
  }
}
