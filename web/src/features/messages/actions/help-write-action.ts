"use server";
import { isUuid } from "../domain/is-uuid";
import { isHelpMode } from "../domain/ai-chat";
import { helpWrite } from "../services/help-write";

// Help me write in the send box: returns the new draft for the box; nothing is sent or stored.
export async function helpWriteAction(thread: string, draft: string, mode: string, lang: string | null): Promise<{ text?: string; error?: string }> {
  const text = draft.trim();
  if (!isUuid(thread) || !isHelpMode(mode)) return { error: "Reload the page and try again." };
  if (!text) return { error: "Write something first." };
  return helpWrite(thread, text, mode, lang);
}
