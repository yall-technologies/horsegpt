import "server-only";
import type { ChatPrefs } from "./chat-prefs";
import { call } from "./call";

export const setChatPrefs = (p: ChatPrefs) =>
  call<null>("dm_chat_prefs_set", { p_show_typing: p.showTyping, p_show_online: p.showOnline });
