import "server-only";
import { call } from "./call";
import { switchOn } from "./switch-on";

// "@HorseGPT ..." in a chat: nothing is sent to the chat. HorseGPT chat opens with the question; it answers from my own
// records with sources, and its Send a message tool drafts the reply for me to post. Refused in a No AI chat.
export async function askHorseGptFrom(thread: string, question: string): Promise<string | { error: string }> {
  const [on, ok] = await Promise.all([switchOn("messages_ask_horsegpt_on"), call<boolean>("dm_ai_ok", { p_thread: thread })]);
  if (!on) return { error: "@HorseGPT is off right now. Your words are still here." };
  if (!ok.ok || ok.data !== true) return { error: "AI is off in this chat. Your words are still here." };
  return `/chat?${new URLSearchParams({ q: question })}`;
}
