"use server";
import { supabaseServer } from "@core/supabase/server";
import { SEARCH_MAX, SEARCH_MIN, onePerChat, type ChatHit } from "../domain/chat-search-shared";

export type SearchState = { q?: string; hits?: ChatHit[]; error?: "chatSearch.short" | "chatSearch.failed" };

// Finds words inside the member's own past chats. The database only returns chats they may read, and never temporary ones.
export async function searchChats(_: SearchState, f: FormData): Promise<SearchState> {
  const q = String(f.get("q") ?? "").trim().slice(0, SEARCH_MAX);
  if (!q) return {};
  if (q.length < SEARCH_MIN) return { q, error: "chatSearch.short" };
  const sb = await supabaseServer();
  const { data, error } = await sb.rpc("chat_search", { p_q: q });
  if (error) return { q, error: "chatSearch.failed" };
  return { q, hits: onePerChat(data ?? []) };
}
