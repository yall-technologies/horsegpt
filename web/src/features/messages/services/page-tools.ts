import "server-only";
import { call } from "./call";

// A page's inbox tools for its team (horsegpt.page_tools_get): saved replies, keyword replies, away message, assistant.
export type SavedReply = { id: string; title: string; body: string; shortcut: string | null };
export type PageTools = { replies: SavedReply[]; keywords: { id: string; keyword: string; reply_id: string }[]; away: { on: boolean; body: string | null } | null; assistant: boolean };

export async function pageTools(page: string): Promise<PageTools | null> {
  const r = await call<PageTools | null>("page_tools_get", { p_page: page });
  return r.ok ? r.data : null;
}
